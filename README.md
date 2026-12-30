# Playlist calculator

Paste a link to a YouTube playlist. A cassette slides into a tape deck, a counter rolls to the real length, and you see how long it takes at a faster speed and on which day you will finish.

Live: https://youtube-length-calculator.netlify.app

- Reads any form of playlist link, or just the ID.
- Speeds from 1x to 2x, and a range of videos if you do not want all of them.
- A day-by-day plan from the time you have, the weekdays you watch and a start date. Videos stay whole; only a video longer than one day's time is split.
- Private, deleted and live videos are shown and not counted.
- A link that brings the same settings back, and the plan as text to copy.
- Two invented sample tapes that work without YouTube.

## How it works

| Folder | What is in it |
|---|---|
| `src/core/` | All the thinking: links, times, plan, dates, share link. No page code, so it is easy to test. |
| `src/ui/`, `src/styles/`, `index.html` | The page: drawing, movement, input. |
| `server/` | Asks YouTube for a playlist and turns every failure into one clear code. |
| `netlify/functions/playlist.mts` | The address `/api/playlist/:id` on Netlify. |
| `dev/` | The same address for local work, and a fake YouTube. |

The page never talks to YouTube and never sees the API key. It sends the playlist ID to the function, which reads the list 50 videos at a time and asks for their lengths 50 at a time. A playlist of 500 videos costs 21 units of the 10,000 YouTube gives per day; the largest possible one, 5,000 videos, costs 201.

What protects that daily amount:

- Answers are kept in Netlify's shared cache for 6 hours, and an older one may be shown for up to 24 hours more while a new one is fetched. YouTube allows 30 days.
- One address can ask 10 times a minute. Netlify can take up to 10 seconds to start blocking.
- Only real-looking playlist IDs are passed on, without extra text in the address, and not from other websites.

Someone determined could still use up a day's units with many different large playlists. Nothing is charged; the page then says so and the samples keep working.

Dates are counted as calendar days, not as 24-hour steps, so clock changes and time zones cannot move them.

## Run it

Needs Node 24 or newer.

```
npm install
npm run dev:fake   # http://127.0.0.1:4393 with a fake YouTube, no key needed
npm run dev        # with the real YouTube, if .env.local holds a key
npm run check      # types, lint, tests, build
npm run preview    # the built page, with the live site's security policy
npm run preview:fake   # the same with a fake YouTube, then in a second window:
npm run check:page     # uses the page in Edge like a visitor (PAGE_BROWSER=chrome for Chrome)
```

In fake mode, paste `PLfake-normal-0001`, `PLfake-mixed-00001`, `PLfake-five-hundred`, `PLfake-private-0001` or `PLfake-quota-00001`. The rest are in `dev/fake-youtube.ts`.

## Connect it to YouTube

Until this is done the site works with the samples and says that it is not connected. It takes about ten minutes and costs nothing.

**1. Create a key**

1. Open [Google Cloud](https://console.cloud.google.com/projectcreate) and create a project for this site only, for example `playlist-calculator`. YouTube's rules ask for one project per site.
2. With that project selected, open [YouTube Data API v3](https://console.cloud.google.com/apis/library/youtube.googleapis.com) and press **Enable**.
3. Open [Credentials](https://console.cloud.google.com/apis/credentials), press **Create credentials**, then **API key**. Name it `playlist-calculator-netlify`.
4. Under **API restrictions**, choose **Restrict key** and tick only **YouTube Data API v3**.
5. Leave **Application restrictions** on **None**. The key is used by a server, so a website restriction would block it, and Netlify's servers have no fixed address to allow.
6. Create it and copy the key. Do not paste it in a chat, a file in this repository, or `netlify.toml`.

**2. Give it to Netlify**

1. In Netlify, open the project, then **Project configuration**, **Environment variables**, **Add a variable**.
2. Key: `YOUTUBE_API_KEY`. Value: the key. Turn on **Contains secret values**. If Netlify asks for scopes, **Functions** must be included.
3. Open **Deploys** and start a new deploy. The key only takes effect after one.

**3. Check it.** Open the site and load any public playlist.

| The page says | What to do |
|---|---|
| This site is not connected to YouTube yet | The name is not exactly `YOUTUBE_API_KEY`, or there was no new deploy. |
| YouTube did not accept this site's connection | The API is not enabled in that project, the restriction is wrong, or part of the key is missing. |
| This site has used all the questions YouTube allows | Wait until midnight Pacific time. |

For local use, put `YOUTUBE_API_KEY=...` in a file named `.env.local`. Git ignores it.

If the key ever leaks, create a new one, replace the value on Netlify, deploy, then delete the old key.

## Credits

- Playlist data comes from YouTube through the YouTube API Services. By using it you agree to the [YouTube Terms of Service](https://www.youtube.com/t/terms); see also [Google's privacy policy](https://policies.google.com/privacy) and the site's own `privacy.html`. This site is not made or approved by YouTube.
- The idea of adding up a playlist, and the first version of this site, came from playlistlength by [Aman Kumar](https://github.com/Aman2104). This version was written from scratch and contains none of that code.
- The “Developed with YouTube” logo is YouTube’s own file, unchanged, downloaded on 30 December 2026 from https://developers.google.com/static/youtube/images/developed-with-youtube-sentence-case-light.png, linked on the [branding guidelines](https://developers.google.com/youtube/terms/branding-guidelines). It is shown only beside playlists loaded from YouTube and links to them.
- Fonts: Barlow and Reenie Beanie, both under the SIL Open Font License. Their licences are in `public/fonts/`.
