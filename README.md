# YouTube Playlist Calculator

A static site with two tools for YouTube playlists:

- `index.html` adds up the length of a playlist, or of a range of its videos, and shows it at several playback speeds.
- `table.html` splits a playlist into a daily timetable from the hours you want to watch per day.

There is no server and no build step. The pages call the YouTube Data API v3 straight from the browser.

## Add your API key

1. In [Google Cloud](https://console.cloud.google.com/apis/credentials), pick a project, turn on **YouTube Data API v3** and create an API key.
2. Copy `javascript/config.example.js` to `javascript/config.js`.
3. Put the key between the quotes in `javascript/config.js`.

Git ignores `config.js`, so a host that deploys from this repository will not have it. Upload the file there yourself, or have the host's build step write it. Without a key, the pages show a message instead of a result.

## Limit the key

Keeping the key out of Git does not make it secret. Every visitor's browser downloads it, so anyone can read it. Edit the key in Google Cloud and set both limits:

- **Application restrictions**: Websites, with only your site's address.
- **API restrictions**: YouTube Data API v3 only.
