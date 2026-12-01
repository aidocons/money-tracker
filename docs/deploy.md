# Deploying Goalpost

Goalpost is a static site. Cloudflare Pages builds it from a private GitHub repo and serves it over HTTPS.

## 1. Push the repo to GitHub

1. Create a **private** GitHub repository.
2. Push this project to it (the `goalpost-pwa` branch, or `main` after merging).

## 2. Create the Pages project

1. Open the Cloudflare dashboard and go to **Workers & Pages → Create → Pages → Connect to Git**.
2. Authorise Cloudflare for GitHub and select the repository.
3. Set the build configuration:
   - **Framework preset:** None
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Under **Environment variables**, add `NODE_VERSION` = `20`.
5. Click **Save and Deploy**. The first build takes a minute or two.

Cloudflare gives you a `*.pages.dev` URL when the build finishes. Every later push to the branch redeploys automatically.

## 3. Install on iPhone

1. Open the `*.pages.dev` URL in **Safari** on the iPhone.
2. Tap **Share → Add to Home Screen**.
3. Launch Goalpost from the home screen.

## 4. Offline check

1. Open Goalpost from the home screen once while online, so it caches.
2. Turn on **Airplane Mode**.
3. Close and reopen Goalpost from the home screen. Home should load.

Videos stream only when online. The overspend video needs a connection; the app shows a fallback when offline.

## Replacing the placeholder videos

1. Prepare up to 5 MP4 files: 720p, 30 to 60 seconds, 25 MB or smaller each.
2. Copy them into `public/videos/`.
3. Update `public/videos/manifest.json` to list the file names, for example `["placeholder-1.mp4", "my-clip.mp4"]`.
4. Commit and push. Cloudflare redeploys automatically.
