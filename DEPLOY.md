# War of the Roses — Pi Deployment

Project-specific deployment notes. For general Pi operations (SSH, nginx conventions, health checks), see [ANGUSPI_OPERATIONS.md](./ANGUSPI_OPERATIONS.md).

---

## Quick Reference

| Detail | Value |
|---|---|
| URL | `http://anguspi.local/war-of-roses/` |
| Port | N/A (static site) |
| Pi directory | `~/war-of-roses/` |
| Database | none |
| pm2 process | none |
| Nginx config | `/etc/nginx/sites-available/anguspi` — `location /war-of-roses/` block |
| GitHub | https://github.com/gwpcasey/war-of-roses |

---

## Deploy Updates

Static site — pull latest from git, no restart needed:

```bash
ssh gordon@anguspi.local "cd ~/war-of-roses && git pull"
```

---

## First-Time Setup

1. Clone repo:
   ```bash
   ssh gordon@anguspi.local "git clone https://github.com/gwpcasey/war-of-roses.git ~/war-of-roses"
   ```
2. Set permissions so Nginx (running as `www-data`) can read the files:
   ```bash
   ssh gordon@anguspi.local "chmod 755 ~/war-of-roses && chmod 644 ~/war-of-roses/index.html"
   ```
3. Add a `location` block to the shared Nginx config on the Pi:
   ```nginx
   # War of the Roses (static site)
   location /war-of-roses/ {
       alias /home/gordon/war-of-roses/;
       index index.html;
   }
   ```
4. Test and reload:
   ```bash
   sudo nginx -t && sudo systemctl reload nginx
   ```
5. Visit `http://anguspi.local/war-of-roses/`.

---

## Path prefix considerations

The game runs at `/war-of-roses/` on the Pi, but everything in `index.html` uses **relative paths** (`css/main.css`, `js/units.js`, etc.), which resolve correctly under any base path. No client-side routing changes are required.

Nothing in the game uses `fetch()` or absolute URLs — all assets are relative, so the same build serves at `/`, `/war-of-roses/`, or any other prefix without modification.
