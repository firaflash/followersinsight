# FollowersInsight

FollowersInsight is a free, open-source Instagram year-in-review and data analyzer. It turns an Instagram JSON data export into a private dashboard of followers, following, engagement, conversations, stories, and activity.

The export is processed locally in your browser. FollowersInsight does not upload the ZIP, report data, or extracted media to application servers.

## Features

- Interactive dashboard for followers, following, likes, stories, and conversations
- Story-style wrapped report
- Profile photo and exported story media support
- Instagram JSON and ZIP export validation
- Browser-side ZIP extraction and report generation
- Progress and cancellation while processing large exports
- Responsive light and dark themes
- No Instagram account connection or password required
- Personalized report routes excluded from search indexing

## Privacy

FollowersInsight reads and processes your export entirely in the browser. ZIP contents and generated reports are held in memory while the page is open and are not saved to a database or intentionally uploaded.

The only persistent application preference is the selected light or dark theme. Vercel Analytics may collect general website usage data separately from the contents of your Instagram export.

For details, see [the privacy policy](app/privacy/page.tsx).

## Tech stack

- Next.js 16
- React 19
- TypeScript
- Tailwind CSS 4
- fflate for browser-side ZIP processing
- Vitest for unit and component tests
- pnpm

## Requirements

- Node.js 20 or newer
- pnpm 10 or newer

## Getting started

1. Install dependencies:

   ```bash
   pnpm install
   ```

2. Start the development server:

   ```bash
   pnpm dev
   ```

3. Open [http://localhost:3000](http://localhost:3000).

Create a production build with:

```bash
pnpm build
pnpm start
```

## Instagram export

FollowersInsight expects a ZIP download produced with Instagram's **JSON** export format. HTML exports are not supported.

To request a usable export:

1. Open Instagram account settings.
2. Go to **Accounts Center > Your information and permissions > Download your information**.
3. Select **Download or transfer information**.
4. Choose an account and select a date range or custom range.
5. Request the export in **JSON** format.
6. Download the resulting ZIP and upload it on the FollowersInsight homepage.

The available report sections depend on the information included in the export.

## Available scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the Next.js development server |
| `pnpm build` | Create a production build |
| `pnpm start` | Serve the production build |
| `pnpm test` | Run the Vitest suite |

## Environment variables

No environment variables are required for local development.

For production metadata and canonical URLs, optionally set:

```env
NEXT_PUBLIC_SITE_URL=https://your-domain.example
```

If `NEXT_PUBLIC_SITE_URL` is not set, the application uses `VERCEL_PROJECT_PRODUCTION_URL` on Vercel, then falls back to `http://localhost:3000`.

## Project structure

```text
app/                 Next.js routes, layouts, and metadata
components/          Homepage and report UI components
lib/export/          ZIP inspection and browser-side extraction
lib/insights/        Data normalization and report generation
lib/media/           Profile photo and story media handling
lib/share/           Share-card rendering
public/              Static images and icons
```

## Testing

Run the complete test suite:

```bash
pnpm test
```

The tests cover ZIP extraction, export normalization, report generation, upload state, charts, media handling, sharing, and SEO metadata.

## Contributing

Contributions are welcome.

1. Fork the repository.
2. Create a feature branch.
3. Make your changes.
4. Run `pnpm test` and `pnpm build`.
5. Open a pull request.

Please do not include real Instagram exports or personal data in issues, tests, fixtures, or pull requests.

## License

This project is licensed under the [MIT License](LICENSE).
