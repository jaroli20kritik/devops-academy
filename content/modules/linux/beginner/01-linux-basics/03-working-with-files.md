---
slug: working-with-files
title: Files aur folders ke saath kaam — mkdir, cp, mv, rm, cat, head, tail
module: linux
difficulty: beginner
order: 3
estimatedMinutes: 40
prerequisites: [filesystem-and-navigation]
projectStep: null
officialDocs:
  - https://www.gnu.org/software/coreutils/manual/coreutils.html
  - https://www.gnu.org/software/coreutils/manual/html_node/rm-invocation.html
  - https://www.gnu.org/software/coreutils/manual/html_node/tail-invocation.html
  - https://manpages.ubuntu.com/manpages/noble/man1/less.1.html
lastVerified: 2026-12-10
---

## 1. What is it?

Roz ke file operations ke commands:

| Command | Kaam |
| --- | --- |
| `mkdir` / `mkdir -p` | Folder banao (`-p`: parent folders bhi, already ho to error nahi) |
| `touch` | Khali file banao (ya timestamp update) |
| `cp` / `cp -r` | Copy (file / folder recursive) |
| `mv` | Move ya rename |
| `rm` / `rm -r` | Delete (file / folder) — **recycle bin nahi hai** |
| `cat` | Poori file print |
| `less` | Badi file page-by-page (search ke saath) |
| `head` / `tail` | Shuru / aakhri lines |
| `tail -f` | File ko live follow (naye log lines aate dikhte hain) |
| `wc -l` | Lines count |

Editors: `nano` (beginner-friendly), `vim` (powerful, servers pe hamesha milta hai).

## 2. Why do we need it?

- Server ya container pe GUI nahi — config badalna, log padhna, backup lena sab commands se.
- CI pipeline scripts: `mkdir -p artifacts`, `cp -r publish/ artifacts/`.
- Production incident: `tail -f /var/log/...` se live errors dekhna.
- Deploy se pehle config backup: `cp appsettings.json appsettings.json.bak`.

## 3. What problem does it solve?

1. **Bina GUI file management** → cp/mv/rm/mkdir.
2. **Bade logs padhna** → less, head, tail (poori 2 GB file `cat` karna galti).
3. **Live monitoring** → `tail -f`.
4. **Automation** → ye sab commands scripts mein.

## 4. Simple Hinglish explanation

Office ki **file almirah** socho:

- `mkdir -p` = naya drawer (aur zarurat ho to poora cabinet bhi).
- `cp` = photocopy (original wahin rehta hai).
- `mv` = file ek drawer se doosre mein ya label badalna (rename).
- `rm` = **shredder** — wapas nahi aata. Linux mein recycle bin nahi hota (terminal se).
- `cat` = poori file table pe phaila do.
- `less` = file ka ek-ek page palto; `/word` se search.
- `head` / `tail` = pehle / aakhri pages.
- `tail -f` = register ke aakhri page pe nazar, naya entry aate hi dikh jaaye.

**Wildcards (globbing):** `*` = kuch bhi (`*.log`), `?` = ek character, `{a,b}` = list (`mkdir -p deploy/{staging,production}`). Shell inhe command chalne se pehle expand karta hai.

`rm` safety:

- `rm -i` — har file pe confirm.
- `rm -r` — folder recursive; `rm -rf` — bina pooche, errors ignore. **Sabse khatarnak command**: galat path (`rm -rf / tmp` mein ek space!) = disaster.
- Pehle `ls <path>` se dekho kya delete hoga.

## 5. Normal-life example

```analogy
Office almirah (normal life)             → Linux file commands
Naya drawer                              → mkdir -p
Photocopy                                → cp (-r folder ke liye)
File doosre drawer mein / naya label     → mv
Shredder (wapas nahi)                    → rm (recycle bin nahi)
Poori file table pe                      → cat
Page-by-page padhna, search              → less (/word, q)
Register ka aakhri page live dekhna      → tail -f
```

Farak: office mein shredder mein jaane se pehle koi poochh leta hai; `rm` nahi poochhta — isliye `rm -i` ya pehle `ls` ki aadat.

## 6. Software development example

EMS deploy configs banana aur log check karna:

```bash
cd ~/ems
mkdir -p deploy/{staging,production}
touch deploy/staging/appsettings.Staging.json
cp deploy/staging/appsettings.Staging.json deploy/production/appsettings.Production.json

# deploy se pehle backup
cp -r deploy deploy-backup-2026-12-10

# log check
head -n 3 logs/app.log      # app start hua?
tail -n 20 logs/app.log     # aakhri errors
tail -f logs/app.log        # live (Ctrl+C se band)
```

CI pipeline script mein (GitHub Actions `run:` step):

```bash
mkdir -p artifacts
cp -r src/Ems.Api/bin/Release/net10.0/publish/. artifacts/
ls -la artifacts
```

`publish/.` (dot) ka matlab — folder ke **andar** ki saari cheezein (hidden files bhi), folder khud nahi.

## 7. Architecture diagram

```mermaid
flowchart LR
    F["appsettings.Staging.json"] -->|"cp"| C["copy: appsettings.Production.json<br/>(original bhi rehta hai)"]
    F -->|"mv"| M["naya naam / naya folder<br/>(original jagah khali)"]
    F -->|"rm"| X["delete<br/>(recycle bin nahi)"]
    L["logs/app.log (bada)"] -->|"head -n"| H["shuru ki lines"]
    L -->|"tail -n"| T["aakhri lines"]
    L -->|"tail -f"| TF["live naye lines"]
    L -->|"less"| LS["page-by-page + /search"]
```

`cp` copy banata hai, `mv` jagah/naam badalta hai, `rm` hamesha ke liye hatata hai. Badi log files ko `cat` ki jagah head, tail, tail -f ya less se padho.

## 8. Step-by-step working process

1. `pwd` — sahi jagah ho?
2. `mkdir -p path/to/folder`.
3. `cp source dest` (folder: `cp -r`). Overwrite se bachna ho to `cp -i` ya `cp -n`.
4. `mv old new` — rename; `mv file folder/` — move.
5. Delete se pehle `ls <path>`; phir `rm` / `rm -r`.
6. Padhna: chhoti file `cat`, badi `less` (`q` exit, `/text` search, `n` next, `G` end).
7. Logs: `tail -n 50`, live `tail -f` (`Ctrl+C`).
8. Edit: `nano file` (`Ctrl+O` save, `Ctrl+X` exit).

## 9. Installation and configuration

Sab coreutils mein pehle se (`less`, `nano` Ubuntu pe default). Vim:

```bash
sudo apt install vim
```

Vim survival: `i` (insert), `Esc`, `:wq` (save + quit), `:q!` (bina save quit).

Safety alias (optional, `~/.bashrc`):

```bash
alias rm='rm -i'
alias cp='cp -i'
alias mv='mv -i'
```

Dhyan: scripts mein aliases kaam nahi karte (non-interactive shell) — scripts mein khud dhyan rakho.

## 10. Practical commands and code

```terminal
$ mkdir -p deploy/staging deploy/production
$ touch deploy/staging/appsettings.Staging.json
$ cp deploy/staging/appsettings.Staging.json deploy/production/appsettings.Production.json
$ ls deploy/*
$ cp -r deploy deploy-backup
$ rm -r deploy-backup
$ head -n 3 logs/app.log
$ tail -n 2 logs/app.log
$ wc -l logs/app.log
$ tail -f logs/app.log
```

```code-explain
cp -r deploy deploy-backup
1. cp            → copy
2. -r            → recursive: folder aur uske andar sab
3. deploy        → source folder
4. deploy-backup → destination (nahi hai to isi naam se banega; hai to uske andar deploy/ copy hoga)
```

Ye last point common confusion hai: destination folder pehle se exist kare to `cp -r a b` → `b/a` banta hai.

## 11. Expected output

```terminal
#! recorded: bash 5.2, Ubuntu 24.04 (course ka cloud workspace), 10 Dec 2026
$ mkdir -p deploy/staging deploy/production
$ touch deploy/staging/appsettings.Staging.json
$ cp deploy/staging/appsettings.Staging.json deploy/production/appsettings.Production.json
$ ls deploy/*
deploy/production:
appsettings.Production.json

deploy/staging:
appsettings.Staging.json
$ cp -r deploy deploy-backup
$ rm -r deploy-backup
$ head -n 3 logs/app.log
2026-12-10 09:00:01 INFO  Ems.Api started on port 8080
2026-12-10 09:00:05 INFO  GET /api/employees 200 12ms
2026-12-10 09:01:10 WARN  GET /api/employees/42 404 3ms
$ tail -n 2 logs/app.log
2026-12-10 09:06:00 INFO  GET /health/ready 200 1ms
2026-12-10 09:07:45 ERROR GET /api/employees/report 500 1499ms Timeout expired
$ wc -l logs/app.log
10 logs/app.log
$ rm deploy/production
rm: cannot remove 'deploy/production': Is a directory
```

Successful commands (mkdir, touch, cp, rm) kuch print nahi karte — Linux ka "no news is good news" rule. Folder pe bina `-r` ke `rm` error deta hai. (`tail -f` live chalta hai, isliye recorded block mein nahi.)

## 12. Common errors and solutions

```callout-mistake
Galti: `rm -rf $DIR/` jab DIR khali variable ho
Kyun: Command `rm -rf /` ban jaata hai.
Solution: Scripts mein `set -u` aur `rm -rf "${DIR:?DIR not set}/"` (khali ho to script ruk jaati hai) — scripting lesson.
```

```callout-mistake
Error: "cp: -r not specified; omitting directory 'deploy'"
Kyun: Folder copy bina -r ke.
Solution: `cp -r deploy backup`.
```

```callout-mistake
Galti: 2 GB log file pe `cat`
Kyun: Terminal hang, scroll mein kuch nahi milta.
Solution: `less`, `tail -n 100`, ya `grep` (agla chapter).
```

```callout-mistake
Galti: mv se galti se file overwrite
Kyun: Destination naam ki file pehle se thi; mv chupchaap overwrite karta hai.
Solution: `mv -i` / `mv -n`; pehle `ls`.
```

## 13. Industry-level usage

- Incident response: `tail -f` ya `kubectl logs -f` (same idea) se live errors.
- Config changes se pehle backups (`.bak` ya timestamped), aur aakhir mein config management (Ansible) / IaC — manual edits kam.
- CI artifacts: `mkdir -p`, `cp -r`, phir upload.
- Log rotation tools purani logs compress/delete karte hain — manual `rm` nahi.

## 14. Best practices

- Destructive command se pehle `pwd` + `ls`.
- `rm -rf` sirf jab path 100% pata ho; scripts mein variable guards.
- Bade files: less/head/tail, cat nahi.
- Naye folder trees: `mkdir -p` + brace expansion.
- Backup naming mein date: `cp app.json app.json.2026-12-10.bak`.
- Production pe manual edit kam se kam; changes Git + pipeline se.

## 15. Beginner interview questions

### Q1. `cp` aur `mv` mein farak?
cp copy banata hai (original rehta hai); mv move/rename karta hai (original jagah se hat jaata hai).

### Q2. Folder delete kaise karte hain?
`rm -r folder` (khali folder: `rmdir`).

### Q3. Badi log file ki aakhri 50 lines kaise dekhoge?
`tail -n 50 file.log`.

### Q4. `mkdir -p` ka -p kya karta hai?
Missing parent folders bhi banata hai, aur folder pehle se ho to error nahi deta.

## 16. Advanced interview questions

### Q1. `tail -f` aur `tail -F` mein farak?
-f file descriptor follow karta hai; log rotate hone (file rename + nayi file) pe purani file pe atak jaata hai. -F naam follow karta hai aur nayi file ban jaane pe use reopen karta hai — rotated logs ke liye better.

### Q2. File delete ki lekin disk space free nahi hui — kyun?
Koi process (jaise app) abhi bhi file open rakhe hue hai; inode tab tak free nahi hota. `lsof | grep deleted` se dhundho; process restart ya file truncate (`: > file`) karo.

### Q3. `cp -r src dest` mein dest exist kare aur na kare — farak?
Na ho to dest = src ki copy; ho to dest/src ban jaata hai. Contents copy karne ho to `cp -r src/. dest/`.

### Q4. Production log file ko kaise "khali" karoge bina app ko tode?
`truncate -s 0 file` ya `: > file` — file wahi rehti hai (app ka open handle valid), content zero. `rm` karne se app purani (deleted) file mein likhti rahegi.

## 17. Hands-on assignment

- [ ] `~/ems/deploy/{staging,production}` ek command mein banao
- [ ] Ek config file banao, copy karo, rename karo, aur backup folder (`cp -r`) banao
- [ ] `less` mein ek log file kholo, `/ERROR` se search karo, `n` se next, `q` se exit
- [ ] Ek terminal mein `tail -f logs/app.log`, doosre mein `echo "test line" >> logs/app.log` — live line dekho
- [ ] `nano` se file edit + save karo; `vim` mein khol ke `:q!` se nikalna practice karo
- [ ] `cp -r a b` ka behaviour test karo jab b exist kare aur na kare

## 18. Revision notes

- `mkdir -p`, `touch`, `cp` (-r, -i), `mv` (rename/move), `rm` (-r, -i; recycle bin nahi)
- Padhna: `cat` (chhoti), `less` (badi; /search, q), `head`/`tail -n`, `tail -f` (live), `wc -l`
- Wildcards: `*`, `?`, `{a,b}`
- Success pe aksar koi output nahi
- `rm -rf` + khali variable = disaster; guards use karo
- `cp -r src/. dest/` = sirf contents
- Deleted-but-open file disk nahi chhodti (`lsof`)
- Editors: nano (Ctrl+O, Ctrl+X), vim (i, Esc, :wq, :q!)
