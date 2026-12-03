# ZIP upload and processing flow

## Short answer

The ZIP is **not uploaded to a server**. The browser gives the selected file to the landing page's upload component, which keeps a `File` reference in React state and inspects the ZIP's file index locally. The app does not extract the archive or read its file contents. The file is not written to app storage, a database, or `localStorage`.

## What happens

1. On the landing page, `components/home/upload-zone.tsx` accepts a file through the file picker or drag-and-drop.
2. `components/home/use-upload-flow.ts` receives the browser `File` object. It checks that the filename ends in `.zip` and rejects files larger than 500 GiB. This is an extension check, not a full ZIP validation.
3. When the user chooses **Analyze my export**, `useUploadFlow.start()` calls `inspectZip(file)` from `lib/export/inspect-zip.ts`.
4. `inspectZip` reads ZIP metadata in the browser: it locates the end-of-central-directory record, reads the central directory, and checks entry names for expected Instagram export files. It reports entry counts, file formats, and whether certain categories appear to be present.
5. It does **not** decompress entries, parse JSON or HTML, validate the export's contents, or calculate insights from the user's data.
6. When the user chooses **Open my Wrapped**, `upload-zone.tsx` calls `buildSampleReport()` and routes to `/wrapped`. That report contains sample data; it is not derived from the selected ZIP.

## Where the file and results are kept

- The selected `File` reference and inspection result live in the `useUploadFlow` React state for the upload component. The browser reads the original file through `File.slice()` and `arrayBuffer()`; the app does not copy it to a server.
- Inspection results are metadata held in React state, not persistent storage.
- The ZIP is not saved to `localStorage`, IndexedDB, or a database by this flow. The report provider holds the subsequent sample report in in-memory React context.
- Resetting the upload, replacing the selection, leaving/reloading the page, or closing the tab clears the app's in-memory references. The original file remains wherever the user saved it on their device.

## Network and persistence

The inspected flow has no upload request or API endpoint for the ZIP. The browser's file picker only grants the page access to the selected file; it does not transmit the file. The code path for inspection is `components/home/upload-zone.tsx` → `components/home/use-upload-flow.ts` → `lib/export/inspect-zip.ts`.

This describes the current implementation. Product copy that says the export is analyzed or insights are generated should not be read as evidence that full export processing is implemented: real ZIP extraction, data parsing, and export-derived insights are not part of this flow yet.
