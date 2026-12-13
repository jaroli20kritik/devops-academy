---
slug: docker-build-and-push
title: Docker image build aur GHCR pe push — tags, cache, provenance
module: github-actions
difficulty: intermediate
order: 3
estimatedMinutes: 55
prerequisites: [secrets-variables-environments, build-tag-and-run-images]
projectStep: 9
officialDocs:
  - https://docs.github.com/en/actions/tutorials/publish-packages/publish-docker-images
  - https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry
  - https://github.com/docker/build-push-action
  - https://github.com/docker/metadata-action
  - https://github.com/actions/attest
  - https://docs.docker.com/build/cache/backends/gha/
lastVerified: 2026-12-11
---

## 1. What is it?

**EMS project step 9**: `src/Ems.Api/Dockerfile` se image banana aur **GitHub Container Registry (GHCR, `ghcr.io`)** pe push karna — automatically, main branch aur version tags pe. PR pe image **build hoti hai lekin push nahi** (Dockerfile toota to PR pe hi pata chale).

File: `samples/ems-github-actions/.github/workflows/docker-publish.yml` (actionlint se validated; GitHub pe chalaya nahi gaya — Docker daemon is course workspace mein nahi hai).

Isme use hone wale actions (Dec 2026 latest majors):

| Action | Kaam |
| --- | --- |
| `docker/setup-buildx-action@v4` | BuildKit builder (cache export, multi-platform) |
| `docker/login-action@v4` | Registry login (`GITHUB_TOKEN` se GHCR) |
| `docker/metadata-action@v6` | Git event se tags + OCI labels banana |
| `docker/build-push-action@v7` | Build + push |
| `actions/attest@v4` | Image ki signed **build provenance** (kis repo / commit / workflow se bani) |

## 2. Why do we need it?

- Docker module mein `docker build -t ems-api:1.0` laptop se chalaya tha — production image laptop se banana = untraceable, unreviewed.
- Har commit ka image chahiye taaki koi bhi version deploy / rollback ho sake.
- Tags manually likhna galti-prone ("latest" overwrite, galat version).
- Azure App Service / Kubernetes ko registry se image pull karni hoti hai — wahan tak automated push chahiye.

## 3. What problem does it solve?

1. **Traceability** → `ghcr.io/ravi-dev/ems-api:sha-<commit>` — image se seedha commit.
2. **Consistent tagging** → metadata-action rules: branch, PR, semver, sha.
3. **No stored passwords** → GHCR ke liye `GITHUB_TOKEN` + `packages: write`.
4. **Speed** → BuildKit layer cache GitHub cache mein (`type=gha`).
5. **Supply chain** → provenance attestation, `gh attestation verify` se check.

## 4. Simple Hinglish explanation

**GHCR basics:**

- Image naam: `ghcr.io/<owner>/<image>` — **lowercase hona zaroori** (Docker reference rules). GitHub username `Ravi-Dev` ho to `ravi-dev` banana padega.
- Pehli push ke baad package ki **visibility** Package settings mein zaroor check karo (naya container package aksar private hota hai). Wahin repo se link aur Actions access set hota hai.
- Public packages free; private packages plan ke GitHub Packages storage / transfer quota mein gine jaate hain.

**Tags jo metadata-action banata hai (hamare config se):**

| Event | Tags |
| --- | --- |
| main pe push | `sha-<pura commit sha>`, `main` |
| PR #42 | `pr-42` (push nahi hota, sirf build) |
| Tag `v1.4.0` | `1.4.0`, `1.4`, `sha-<sha>` |

`latest` hum jaan-boojh ke nahi bana rahe — deploy hamesha immutable `sha-...` tag ya digest se.

**Digest** = image content ka `sha256:...` hash — tag badal sakta hai, digest nahi. build-push-action output `digest` deta hai; attestation aur secure deploys usi pe.

**Cache:** `cache-from: type=gha` + `cache-to: type=gha,mode=max` → BuildKit layers GitHub Actions cache mein; `dotnet restore` layer (Dockerfile mein pehle sirf `.csproj` copy kiye the) unchanged ho to reuse.

## 5. Normal-life example

```analogy
Factory mein bana sealed packet                       → Docker image
Packet pe batch number + manufacturing date          → Tags + OCI labels
Packet ka unique barcode                             → Digest (sha256)
Godown jahan packets rakhe jaate hain                → Registry (ghcr.io)
"Sample" packet testing ke liye, bechne nahi         → PR build (push nahi)
FSSAI certificate ki kaun-si factory ne banaya       → Provenance attestation
```

Farak: batch number dobara chhapa ja sakta hai (tag move ho sakta hai), barcode nahi — isliye production deploy digest / sha tag se.

## 6. Software development example

`docker-publish.yml` ka main hissa:

```yaml
permissions:
  contents: read

jobs:
  image:
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write          # GHCR push
      id-token: write          # attestation signing (OIDC)
      attestations: write
      artifact-metadata: write
    steps:
      - uses: actions/checkout@v7

      - name: Image name (lowercase)
        run: echo "IMAGE=${REGISTRY}/${GITHUB_REPOSITORY_OWNER,,}/ems-api" >> "$GITHUB_ENV"

      - uses: docker/setup-buildx-action@v4

      - name: Login to GHCR
        if: github.event_name != 'pull_request'
        uses: docker/login-action@v4
        with:
          registry: ghcr.io
          username: ${{ github.actor }}
          password: ${{ secrets.GITHUB_TOKEN }}

      - id: meta
        uses: docker/metadata-action@v6
        with:
          images: ${{ env.IMAGE }}
          tags: |
            type=sha,format=long
            type=ref,event=branch
            type=ref,event=pr
            type=semver,pattern={{version}}
            type=semver,pattern={{major}}.{{minor}}

      - id: build
        uses: docker/build-push-action@v7
        with:
          context: .
          file: src/Ems.Api/Dockerfile
          push: ${{ github.event_name != 'pull_request' }}
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
          cache-from: type=gha
          cache-to: type=gha,mode=max

      - name: Provenance attestation
        if: github.event_name != 'pull_request'
        uses: actions/attest@v4
        with:
          subject-name: ${{ env.IMAGE }}
          subject-digest: ${{ steps.build.outputs.digest }}
          push-to-registry: true
```

`context: .` (repo root) kyunki Dockerfile solution ke doosre projects (Domain, Infrastructure) bhi copy karta hai — Docker module jaisa hi. `.dockerignore` mein `bin/`, `obj/`, `.git` hona chahiye.

## 7. Architecture diagram

```mermaid
flowchart LR
    E["push main / tag v1.4.0 / PR"] --> M["metadata-action: tags + labels"]
    M --> B["build-push-action (BuildKit)"]
    C[("GitHub Actions cache: type=gha layers")] <--> B
    B -->|"PR: sirf build"| X["check pass / fail"]
    B -->|"main / tag: push"| R[("ghcr.io/ravi-dev/ems-api: sha-..., main, 1.4.0")]
    B -->|digest| A["actions/attest: provenance (Sigstore)"]
    A --> R
    R --> D["deploy.yml (EMS step 11)"]
```

Ek hi Dockerfile se PR pe validation aur main pe publish; digest attestation aur deploy dono ko jaata hai.

## 8. Step-by-step working process

```visual-steps
1. Docker module wala `src/Ems.Api/Dockerfile` aur `.dockerignore` repo mein hon; local `docker build -f src/Ems.Api/Dockerfile .` ek baar chala ke confirm karo
2. `docker-publish.yml` ko `.github/workflows/` mein rakho
3. PR kholo — "image" job build kare lekin login / push / attest steps skip hon
4. PR merge karo — main push pe image `sha-...` aur `main` tags ke saath GHCR pe jaayegi
5. GitHub profile / org → Packages → `ems-api` → Package settings: repo link karo, visibility decide karo (private ho to App Service ko pull credentials chahiye)
6. `git tag v1.0.0 && git push origin v1.0.0` — `1.0.0` aur `1.0` tags banenge
7. Local machine pe `docker pull ghcr.io/<owner>/ems-api:1.0.0` aur `gh attestation verify oci://ghcr.io/<owner>/ems-api:1.0.0 --owner <owner>`
```

## 9. Installation and configuration

- **GHCR:** alag signup nahi; GitHub account hi. Local pull ke liye (private image): Personal Access Token (classic, `read:packages`) se `docker login ghcr.io`. Workflows mein PAT ki zarurat nahi — `GITHUB_TOKEN`.
- **Plan / cost:** public packages free. Private packages aur Actions cache storage plan ke quotas mein. Artifact attestations ke liye docs mein do baatein milti hain (Dec 2026): action README ke hisaab se Free / Pro / Team pe sirf public repos, private repos ke liye Enterprise Cloud; ek naye docs page pe "all current plans" likha hai — apne plan pe pehle check karna.
- **Alternatives:** Docker Hub (free tier pe pull rate limits), **Azure Container Registry** (Azure module, EMS step 12 — Basic SKU paid, managed identity se pull), AWS ECR.
- Docker Hub pe push karna ho to wahan ka access token repo **secret** mein (`DOCKERHUB_TOKEN`), username variable mein.

## 10. Practical commands and code

Image name lowercase wala logic (owner `Ravi-Dev` maan ke) locally:

```terminal
$ export REGISTRY=ghcr.io GITHUB_REPOSITORY_OWNER=Ravi-Dev GITHUB_ENV=$(mktemp)
$ echo "IMAGE=${REGISTRY}/${GITHUB_REPOSITORY_OWNER,,}/ems-api" >> "$GITHUB_ENV"; cat "$GITHUB_ENV"
```

Image pull aur verify (tumhari machine pe, Docker + gh ke saath):

```bash
docker pull ghcr.io/ravi-dev/ems-api:sha-<commit>
docker inspect --format '{{json .Config.Labels}}' ghcr.io/ravi-dev/ems-api:sha-<commit>
gh attestation verify oci://ghcr.io/ravi-dev/ems-api:sha-<commit> --owner ravi-dev
```

## 11. Expected output

```terminal
#! recorded: bash 5.2 (course workspace, Ubuntu 24.04), 11 Dec 2026
$ export REGISTRY=ghcr.io GITHUB_REPOSITORY_OWNER=Ravi-Dev GITHUB_ENV=$(mktemp)
$ echo "IMAGE=${REGISTRY}/${GITHUB_REPOSITORY_OWNER,,}/ems-api" >> "$GITHUB_ENV"; cat "$GITHUB_ENV"
IMAGE=ghcr.io/ravi-dev/ems-api
$ echo "${REGISTRY}/${GITHUB_REPOSITORY_OWNER}/ems-api" | grep -Eq '^[a-z0-9./_-]+$' && echo valid || echo "invalid: uppercase hai"
invalid: uppercase hai
```

`${VAR,,}` bash ka lowercase expansion hai — runner pe bhi bash hai, isliye yahi line workflow mein hai.

GitHub run mein metadata step ka output (SIMULATED, main push):

```terminal
$ # docker/metadata-action outputs
tags:
  ghcr.io/ravi-dev/ems-api:sha-3f9c2e1d8b7a4c6e9f0a1b2c3d4e5f6a7b8c9d0e
  ghcr.io/ravi-dev/ems-api:main
```

Build step ke end mein (SIMULATED):

```terminal
$ # docker/build-push-action
#22 pushing ghcr.io/ravi-dev/ems-api:main with docker
#22 DONE 6.1s
digest: sha256:9b1f... (build-push-action output "digest")
```

## 12. Common errors and solutions

```callout-mistake
Error: "invalid reference format: repository name must be lowercase"
Kyun: Image naam mein `${{ github.repository_owner }}` jisme capital letters hain.
Solution: Lowercase step (`${GITHUB_REPOSITORY_OWNER,,}`); metadata-action input bhi lowercase rakho.
```

```callout-mistake
Error: "denied: permission_denied: write_package" push pe
Kyun: Job mein `packages: write` nahi, ya package pehle kisi doosri repo se bana hai aur is repo ko access nahi.
Solution: Job permissions mein `packages: write`; Package settings → "Manage Actions access" mein is repo ko Write do.
```

```callout-mistake
Galti: PR (fork se) pe bhi push karne ki koshish → login fail
Kyun: Fork PRs ko write token / secrets nahi milte.
Solution: `push: ${{ github.event_name != 'pull_request' }}` aur login step pe same `if`.
```

```callout-mistake
Galti: Production `ems-api:latest` se deploy
Kyun: `latest` move hota hai; kaunsa code chal raha hai pata nahi, rollback mushkil.
Solution: Immutable `sha-<commit>` / semver tag ya digest se deploy.
```

## 13. Industry-level usage

- Image signing / provenance (Sigstore, attestations) aur SBOM generation supply-chain compliance ke liye badhta hua standard.
- Multi-platform images (`platforms: linux/amd64,linux/arm64`) — ARM servers / Mac developers ke liye; `docker/setup-qemu-action` ke saath ya native ARM runners pe.
- Image vulnerability scanning (Trivy, Docker Scout, GitHub code scanning) push se pehle gate.
- Enterprises aksar private registry (ACR / ECR / Artifactory) aur "promotion" — staging registry se prod registry mein digest copy.

## 14. Best practices

- PR pe build (no push), main / tags pe push.
- Tags: commit sha + semver; deploy digest / sha se.
- `GITHUB_TOKEN` + job-level `packages: write`; PAT avoid.
- BuildKit cache (`type=gha`) + Dockerfile mein restore layer alag.
- OCI labels (metadata-action) — source repo, revision image ke andar.
- Provenance attestation aur deploy se pehle verify (advanced: admission policies).
- `.dockerignore` hamesha.

## 15. Beginner interview questions

### Q1. GHCR kya hai?
GitHub Container Registry (`ghcr.io`) — GitHub ke andar Docker / OCI images store karne ki registry.

### Q2. Workflow GHCR pe login kaise karta hai?
`docker/login-action` with username `github.actor` aur password `GITHUB_TOKEN`; job ko `packages: write`.

### Q3. PR pe image push kyun nahi karte?
PR unmerged code hai (fork se ho sakta hai, token read-only); sirf build se Dockerfile validate karte hain.

### Q4. Tag aur digest mein farak?
Tag ek movable naam hai; digest content ka sha256 hash — immutable.

## 16. Advanced interview questions

### Q1. `type=gha` cache kaise kaam karta hai aur limits kya hain?
BuildKit layer cache GitHub Actions cache service mein export / import hota hai (`mode=max` intermediate layers bhi). Repo cache limit aur eviction rules (7 din unused) apply; bade images pe cache churn ho sakta hai — registry cache (`type=registry`) alternative.

### Q2. Build provenance attestation kya prove karta hai aur kya nahi?
Ye signed statement hai ki ye digest is repo ke is workflow ne is commit se banaya (SLSA provenance). Ye nahi batata ki image secure / vulnerability-free hai — sirf origin aur integrity.

### Q3. Package ko repo se link karna aur "Manage Actions access" kyun zaroori hai?
GHCR packages owner-level hote hain; workflow ka GITHUB_TOKEN sirf un packages pe likh sakta hai jo us repo se linked / access-granted hon. Galat setup pe push 403.

## 17. Hands-on assignment

- [ ] `docker-publish.yml` add karo, PR pe sirf build hota dekho
- [ ] Merge ke baad GHCR mein `sha-...` aur `main` tags dekho
- [ ] `v1.0.0` tag push karke semver tags dekho
- [ ] Package ko repo se link karo, visibility decide karo
- [ ] Local `docker pull` + `docker inspect` labels padho
- [ ] (Public repo pe) `gh attestation verify` chalao

## 18. Revision notes

- EMS step 9: `docker-publish.yml` → GHCR
- setup-buildx@v4, login@v4, metadata@v6, build-push@v7, actions/attest@v4
- PR: build only; main / tag: push
- Permissions: packages write (+ id-token, attestations, artifact-metadata for attest)
- Image naam lowercase (`${OWNER,,}`)
- Tags: sha-<commit>, branch, semver; `latest` avoid in deploys
- Cache: `type=gha`, `mode=max`
- Digest immutable; deploy / attest digest pe
