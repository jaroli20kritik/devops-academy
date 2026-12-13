---
slug: supply-chain-security-sbom-and-signing
title: Software supply chain security — SBOM, image signing, provenance, SLSA aur SHA-pinned actions
module: advanced-devops
difficulty: intermediate
order: 1
estimatedMinutes: 65
prerequisites: [zero-downtime-database-migrations, actions-security-hardening]
projectStep: null
officialDocs:
  - https://slsa.dev/spec/v1.2/
  - https://cyclonedx.org/specification/overview/
  - https://docs.sigstore.dev/cosign/signing/overview/
  - https://docs.github.com/en/actions/security-for-github-actions/using-artifact-attestations
  - https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23
lastVerified: 2026-12-13
---

## 1. What is it?

**Software supply chain** = code se production tak ki poori chain: tumhara code, NuGet/npm dependencies, base images, build system (GitHub Actions), registry (ACR), deploy tools. Attacker kisi bhi kadi ko tod sakta hai — aur aksar tumhare code ko nahi, **chain** ko target karta hai.

Real example jo is saal hua: **March 2026 Trivy supply-chain attack** — attackers ne compromised credentials se `aquasecurity/trivy-action` ke lagbhag saare version tags (reports mein "75 of 76" ya "76 of 77") force-push karke credential-stealer pe point kar diye — sirf ek tag bacha jo GitHub immutable release se protected tha, aur malicious Trivy binaries/images publish kiye. Jo pipelines action ko **tag** (`@0.34.2`) se use kar rahi thi, unhone malware chalaya aur unke CI secrets expose hue. Jo **commit SHA** pe pinned thi, wo safe rahi. (Socket, Snyk, Aqua advisories GHSA-69fq-xp46-6x23 / CVE-2026-33634.) Ironically, ek **security scanner** hi attack vector bana.

Defences ke layers:

- **SBOM** (Software Bill of Materials) — artifact ke andar kya-kya hai (packages + versions + licenses). Formats: **CycloneDX** (OWASP), **SPDX** (Linux Foundation).
- **Vulnerability scanning** — SBOM/image ko CVE databases se match (Trivy, Grype, Microsoft Defender for Containers, GitHub Dependabot).
- **Provenance / attestations** — "ye image is repo ke is commit se, is workflow ne banayi" ka signed proof (in-toto/SLSA provenance; GitHub artifact attestations `actions/attest`).
- **Signing** — Sigstore **cosign** (keyless OIDC signing; latest tag v3.1.6), Notation (Microsoft/CNCF, ACR + Key Vault keys).
- **Verification at deploy** — admission policy sirf signed/attested images allow kare (Kyverno verifyImages, Ratify + Azure Policy on AKS).
- **SLSA** framework — levels ke through maturity; **v1.2** (Nov 2025) ne Build track ke saath **Source track** add kiya.
- **Pinning** — actions commit SHA pe, images digest pe, dependencies lock files ke saath.

## 2. Why do we need it?

- EMS ke 300+ transitive NuGet/npm packages — kisi ek mein CVE ya malicious version (event-stream, ua-parser-js, xz-utils jaisa) poori app ko compromise kar sakta hai.
- Auditors/customers SBOM maangte hain (US Executive Order 14028 ke baad, EU Cyber Resilience Act).
- "Production mein jo image chal rahi hai wo sach mein humare CI ne banayi?" — bina signing/provenance ke koi jawab nahi.
- Naya CVE (Log4Shell jaisa) aaye to minutes mein jawab chahiye: "kaunse services affected?" — SBOM inventory se.

## 3. What problem does it solve?

1. **Visibility** — SBOM se exact components.
2. **Vulnerability response** — CVE → affected artifacts list.
3. **Integrity** — signatures/provenance tampering detect karte hain.
4. **Trusted deploys** — sirf verified images admit.
5. **CI hardening** — SHA pinning, least-privilege tokens, OIDC.

## 4. Simple Hinglish explanation

**SBOM kaise banta hai:** tools lock files/manifests/images padh ke component list banate hain:

- .NET: `dotnet CycloneDX` tool (CycloneDX .NET) ya Microsoft `sbom-tool`; NuGet `packages.lock.json` hona help karta hai.
- npm: `@cyclonedx/cyclonedx-npm`.
- Python: `cyclonedx-py` (is lesson ka real run).
- Images: `syft`, `docker buildx build --sbom=true` (BuildKit attestation), Trivy.

**Signing (cosign keyless) concept:** CI job OIDC token se Sigstore Fulcio short-lived certificate leta hai, image digest sign hota hai, entry Rekor transparency log mein — koi long-lived private key manage nahi karni. Verify: `cosign verify --certificate-identity-regexp '...github.com/contoso/ems/.github/workflows/ems-release.yml@.*' --certificate-oidc-issuer https://token.actions.githubusercontent.com <image>@<digest>`.

**GitHub artifact attestations:** `actions/attest` (provenance/SBOM attestations, Sigstore-backed) + `gh attestation verify oci://<image> --owner contoso`. EMS capstone pipeline mein yahi.

**SLSA Build levels (short):** L1 — provenance exists; L2 — hosted build platform, signed provenance; L3 — hardened, isolated builds (provenance forge nahi ho sakta). GitHub-hosted runners + `actions/attest` se L2–L3 tak pahunchna common hai (reusable workflow isolation ke saath).

**SHA pinning:** `uses: aquasecurity/trivy-action@ed142fd0673e97e23eac54620cfb913e5ce36c25 # v0.36.0` — tag move ho jaaye to bhi tumhara workflow wahi commit chalata hai. Dependabot SHA-pinned actions ko bhi update PRs deta hai (comment version ke saath). GitHub ab **immutable releases** aur org-level "require SHA pinning" policy bhi support karta hai — Trivy incident mein immutable release wala tag hi bacha tha.

## 5. Normal-life example

```analogy
Packet pe ingredients list                          → SBOM
FSSAI/batch recall: "is batch mein contamination"    → CVE → affected SBOMs
Factory ki sealed packaging + hologram              → image signature
"Made in plant X, batch Y, date Z" certificate       → provenance attestation
Dukaan wala sirf sealed + hologram wala maal le      → admission policy (verify before deploy)
Supplier ka "same naam" lekin maal badla hua          → mutable tag hijack (Trivy incident)
Batch number se order karna                          → SHA/digest pinning
```

Farak: dukaan mein nakli hologram aankh se pakadna mushkil; software signature cryptographically verify hota hai — bas verify step lagana zaroori hai.

## 6. Software development example

EMS capstone pipeline (`samples/ems-advanced/capstone/.github/workflows/ems-release.yml`) ka supply-chain hissa:

```yaml
- id: push
  uses: docker/build-push-action@c3c9e263c25d99ce0380d002d59b67737d91b0dc # v7.4.0
  with:
    push: true
    tags: ${{ env.IMAGE }}:${{ github.sha }}
    sbom: true                 # BuildKit SBOM attestation
    provenance: mode=max       # SLSA provenance attestation
- name: Vulnerability scan (fail on CRITICAL)
  uses: aquasecurity/trivy-action@ed142fd0673e97e23eac54620cfb913e5ce36c25 # v0.36.0
  with:
    image-ref: ${{ env.IMAGE }}@${{ steps.push.outputs.digest }}
    severity: CRITICAL
    exit-code: "1"
- name: SBOM (CycloneDX)
  uses: anchore/sbom-action@dfcb83b97731532d72be422cbc51ee64adb6fd56 # v0.24.4
  with:
    image: ${{ env.IMAGE }}@${{ steps.push.outputs.digest }}
    format: cyclonedx-json
- uses: actions/attest@1e69f48acb82d1966a394da916b4c1698aa569d6 # v4.2.2
  with:
    subject-name: ${{ env.IMAGE }}
    subject-digest: ${{ steps.push.outputs.digest }}
    push-to-registry: true
```

Har third-party action commit SHA pe (SHAs GitHub tags se `git ls-remote` karke resolve kiye). `permissions` job-level minimum (`id-token: write`, `attestations: write` sirf image job mein).

## 7. Architecture diagram

Diagram supply chain ke checkpoints dikhata hai — source se cluster admission tak.

```mermaid
flowchart LR
    SRC["Source (branch protection, reviews — SLSA Source track)"] --> CI["CI build (SHA-pinned actions, OIDC, least privilege)"]
    DEPS["NuGet / npm / base image (lock files, digests)"] --> CI
    CI --> IMG["Image @digest"]
    CI --> SBOM["SBOM (CycloneDX)"]
    CI --> PROV["Provenance + signature (attest / cosign → Sigstore)"]
    IMG --> ACR["ACR"]
    SBOM --> ACR
    PROV --> ACR
    ACR --> SCAN["Continuous scanning (Defender / Trivy) → new CVE alerts"]
    ACR --> ADM{"AKS admission: signed + attested + no CRITICAL?"}
    ADM -->|"yes"| RUN["Pods run"]
    ADM -->|"no"| DENY["Rejected"]
```

## 8. Step-by-step working process

```visual-steps
1. Inventory: lock files enable (packages.lock.json, package-lock.json), base images by digest
2. CI hardening: SHA-pin actions, minimal permissions, OIDC, Dependabot for actions + packages
3. Build: SBOM + provenance attestations; vulnerability scan with policy (fail on CRITICAL fixable)
4. Sign/attest image digest (actions/attest ya cosign keyless)
5. Store SBOMs (registry attestations / Dependency-Track) for CVE lookups
6. Deploy: admission verify (Kyverno verifyImages / Ratify + Azure Policy)
7. Continuous: new CVE → SBOM search → patch PRs; incident playbook for compromised dependency/action
```

## 9. Installation and configuration

- SBOM tools (free): `cyclonedx-py` (pip), `@cyclonedx/cyclonedx-npm`, CycloneDX .NET tool, Microsoft `sbom-tool`, `syft`.
- Scanners (free): Trivy (v0.77.0 tag; incident ke baad verified releases/digests use karo), Grype, OSV-Scanner; paid: Microsoft Defender for Containers, Snyk.
- Signing: cosign (v3.1.6), Notation + Azure Key Vault plugin; GitHub artifact attestations (public repos free; private repos GitHub Enterprise Cloud features — docs check karo).
- Dependency-Track (OWASP, free) — SBOM portfolio + CVE monitoring.
- **Is workspace ka sach:** cosign/Trivy/syft binaries yahan nahi chale (downloads blocked; aur npm audit endpoint bhi reachable nahi tha). Real: Python SBOM (cyclonedx-bom 9.0.2), aur workflow ka actionlint + zizmor scan (capstone lesson).

## 10. Practical commands and code

Python demo app ka SBOM (real), phir image-level commands (tumhari machine/CI pe):

```bash
cyclonedx-py requirements security/requirements-demo.txt --of JSON -o /tmp/sbom.cdx.json
python3 -c "import json;d=json.load(open('/tmp/sbom.cdx.json'));print(d['bomFormat'], d['specVersion']);[print(' ', c['name'], c['version'], c.get('purl')) for c in d['components']]"
# Image level:
syft emsacr.azurecr.io/ems-api@sha256:... -o cyclonedx-json > ems-api.cdx.json
trivy image --severity CRITICAL,HIGH --ignore-unfixed emsacr.azurecr.io/ems-api@sha256:...
gh attestation verify oci://emsacr.azurecr.io/ems-api@sha256:... --owner contoso
```

## 11. Expected output

SBOM — **real run** (cyclonedx-bom 9.0.2):

```terminal
#! recorded: cyclonedx-py (cyclonedx-bom 9.0.2) on samples/ems-advanced/security, academy workspace, 13 Dec 2026
$ cyclonedx-py requirements security/requirements-demo.txt --of JSON -o /tmp/sbom.cdx.json; echo "exit=$?"
exit=0
$ python3 -c "import json;d=json.load(open('/tmp/sbom.cdx.json'));print(d['bomFormat'], d['specVersion']);[print(' ', c['name'], c['version'], c.get('purl')) for c in d['components']]"
CycloneDX 1.6
  prometheus-client 0.26.0 pkg:pypi/prometheus-client@0.26.0
```

Har component ka **purl** (package URL: `pkg:pypi/prometheus-client@0.26.0`) — yahi vulnerability databases (OSV, NVD) se match karne ki universal key hai. Requirements file se bana SBOM sirf direct dependencies dikhata hai (pinned); poora transitive tree environment/lock file se banao.

Image scan/verify — **simulated** (tools nahi chale; shape illustrative):

```terminal
$ gh attestation verify oci://emsacr.azurecr.io/ems-api@sha256:... --owner contoso
Loaded digest sha256:... for oci://emsacr.azurecr.io/ems-api@sha256:...
Loaded 1 attestation from GitHub API
✓ Verification succeeded!
```

## 12. Common errors and solutions

```callout-mistake
Galti: Third-party actions tags pe (`@v0`, `@master`, `@0.34.2`)
Kyun: Tag force-push/hijack se tumhara CI attacker ka code chalata hai (March 2026 Trivy incident).
Solution: Full commit SHA + version comment; Dependabot updates; org policy "require SHA pinning".
```

```callout-mistake
Galti: Scanner ne 400 vulnerabilities dikhayin, team ne scanner hi band kar diya
Kyun: Har severity pe fail, unfixable bhi.
Solution: Policy: CRITICAL/HIGH fixable pe fail, baaki report; base image updates (chiseled/distroless kam CVEs), exceptions expiry ke saath.
```

```callout-mistake
Galti: Signing kar li, verify kahin nahi
Kyun: Signature ka fayda tabhi jab deploy pe check ho.
Solution: Admission policy (Kyverno verifyImages / Ratify) — unsigned image reject.
```

## 13. Industry-level usage

- SBOMs compliance requirement ban rahe hain (EO 14028, EU CRA); procurement mein maange jaate hain.
- Sigstore/cosign + GitHub attestations open source aur enterprises mein standard ho rahe hain.
- 2026 ke incidents (Trivy, npm worms) ke baad SHA pinning aur immutable releases ko GitHub aur orgs enforce kar rahe hain.
- Microsoft Defender for Containers ACR images continuously scan karta hai; AKS pe Azure Policy + Ratify image integrity.

## 14. Best practices

- Pin: actions (SHA), images (digest), dependencies (lock files).
- SBOM + provenance har release artifact ke saath; store aur searchable rakho.
- Scan policy practical (fixable CRITICAL/HIGH), exceptions time-bound.
- Sign + **verify at admission**.
- CI least privilege: per-job permissions, OIDC, short-lived tokens.
- Incident playbook: compromised dependency/action → rotate secrets, scope analysis via SBOM/logs.

## 15. Beginner interview questions

### Q1. SBOM kya hai?
Software Bill of Materials — artifact ke components, versions, licenses ki machine-readable list (CycloneDX/SPDX).

### Q2. GitHub Actions ko SHA pe pin kyun karte hain?
Tags mutable hain; SHA immutable — tag hijack hone pe bhi tumhara workflow wahi tested code chalata hai.

### Q3. Image signing ka fayda?
Verify kar sakte ho ki image trusted pipeline se aayi aur badli nahi.

### Q4. SLSA kya hai?
Supply chain security framework jiske tracks (Build, Source) aur levels maturity batate hain; latest v1.2.

## 16. Advanced interview questions

### Q1. Trivy March 2026 incident se kya lessons?
Mutable tags trust boundary nahi; SHA pinning + immutable releases; CI secrets minimal aur short-lived (OIDC); credential rotation atomic honi chahiye (pehle incident ke baad non-atomic rotation se doosra attack hua); security tools bhi supply chain ka hissa.

### Q2. Keyless signing (Sigstore) kaise kaam karta hai?
CI ka OIDC identity token Fulcio se short-lived cert leta hai, signing hoti hai, Rekor transparency log mein record; verifier identity (workflow path) aur issuer match karta hai — private key management nahi.

### Q3. Provenance vs signature?
Signature: "ye bytes is identity ne sign kiye"; provenance: "ye artifact kaise, kahan, kis source/commit/workflow se bana" — signed statement jo policy decisions (sirf main branch se built) ke liye use hota hai.

## 17. Hands-on assignment

- [ ] Apne .NET project ka CycloneDX SBOM banao aur components count karo.
- [ ] Apni repo ke saare workflows mein actions ko SHA pe pin karo (comment ke saath) aur Dependabot `github-actions` ecosystem enable karo.
- [ ] Public repo mein `actions/attest` se image attest karke `gh attestation verify` chalao.
- [ ] Trivy incident advisory padh ke apni pipelines ka exposure checklist banao.

## 18. Revision notes

- Supply chain = deps + base images + CI + registry + deploy.
- March 2026: trivy-action tags hijacked → SHA-pinned pipelines safe.
- SBOM (CycloneDX 1.6 / SPDX), purl; real: cyclonedx-py SBOM.
- Provenance + signing (actions/attest, cosign v3 keyless, Notation) + verify at admission.
- SLSA v1.2: Build + Source tracks.
- Pin everything; scan with practical policy; least-privilege CI.
