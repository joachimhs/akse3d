# Deploy-guide: Akse på akse3d.com / app.akse3d.com

Dato: 2026-06-13

## Domene-kart

| Domene | Innhold | Kilde i repoet |
|---|---|---|
| akse3d.no | Norsk landingsside (statisk) | `landingsside/` |
| akse3d.com | Engelsk landingsside (statisk) | `landingpage/` |
| app.akse3d.com | Akse-appen (statisk SPA, engelsk default) | `build/` etter `npm run build` |

## Bygg

Landingssidene er allerede statiske filer — server mappene direkte.

Appen:
```bash
npm install
npm run build      # → build/ (statiske filer, index.html-fallback)
```
Appen defaulter til engelsk (`app.akse3d.com`). `?lang=no` gir norsk; brukerens
språkvalg huskes i localStorage (`akse-locale`).

## Statisk hosting (eksempel: Nginx)

Appen er en SPA med klient-routing — alle stier som ikke er filer skal serve
`index.html`:
```nginx
server {
  server_name app.akse3d.com;
  root /var/www/akse-app/build;
  location / { try_files $uri $uri/ /index.html; }
}
server {
  server_name akse3d.com;
  root /var/www/akse-landing-en;   # innholdet av landingpage/
  location / { try_files $uri $uri/ =404; }
}
server {
  server_name akse3d.no;
  root /var/www/akse-landing-no;   # innholdet av landingsside/
  location / { try_files $uri $uri/ =404; }
}
```
Samme prinsipp på en CDN / objektlager: pek app-subdomenet på `build/` med
SPA-fallback til `index.html`, og de to landingsdomenene på hver sin mappe.

## Utenfor kodebasen (ditt ansvar)

- DNS: A/CNAME for `akse3d.no`, `akse3d.com`, `app.akse3d.com`.
- TLS-sertifikater for alle tre.
- Faktisk serverprovisjonering / CDN-oppsett.

## Etter at appen er engelsk: regenerer landingsskjermbilder

`landingpage/img/editor.png` og `plantegning.png` viser fortsatt norsk UI.
Åpne appen med engelsk locale (`app.akse3d.com` eller lokalt
`npm run preview` → `http://localhost:4173/`), ta nye skjermbilder og bytt dem
ut (samme filnavn) for en helengelsk landingsside.
