import { useEffect } from "react";
import { GAME_STATS, useFeature } from "./features.ts";

/** Link to the Help page's section about AI assistants. */
export const AI_HELP_HREF = "#help/ai-assistants";

/**
 * Help page: how to use the explorer and what Sync does, why Steam may not
 * share a library and the two ways to fix it, keyboard shortcuts, and how to
 * let an AI assistant read the library. "#help/<id>" opens it at
 * the section with that id.
 */
export default function Help({ signedIn }: { signedIn: boolean }) {
  const gameStats = useFeature(GAME_STATS);
  useEffect(() => {
    const id = window.location.hash.split("/")[1];
    if (!id) return;
    // After the app has moved focus to the top of the new page.
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: "start" }), 0);
    return () => clearTimeout(t);
  }, []);
  return (
    <article className="readable mx-auto max-w-3xl space-y-8 text-[0.9375rem] leading-relaxed">
      <header>
        <a href="#" className="text-sm text-link hover:text-link-hover">
          {signedIn ? "← Back to your library" : "← Back to sign in"}
        </a>
        <h2 className="page-title mt-3 text-2xl">Help</h2>
      </header>

      <Section id="explorer" title="Using the explorer">
        <ul className="list-disc space-y-1.5 pl-6">
          <li>
            <strong>Filters</strong> on the left narrow the list. Each filter in use shows as a
            chip above the results: press a chip to remove that filter, or{" "}
            <strong>Clear all</strong> to start over. The first time you open the explorer it
            shows only <strong>Overwhelmingly Positive</strong> games; untick it under Steam
            reviews to see the rest.
          </li>
          <li>
            Games with <strong>fewer than 10 Steam reviews</strong> are hidden at first, because
            Steam gives them no rating. The line above the results says how many are hidden, and{" "}
            <strong>Show them</strong> brings them back. Searching by name always includes them.
          </li>
          <li>
            <strong>Sort</strong> by pressing a column heading in the table (press again to
            reverse it), or with <strong>Sort by</strong> in the cards view.
          </li>
          <li>
            Switch between <strong>Table</strong> and <strong>Cards</strong> above the results.{" "}
            <a href="#settings" className="text-link hover:text-link-hover">Settings</a> chooses
            which filters and table columns are shown.
          </li>
          <li>
            Open a game for its own page: <strong>Play</strong> and{" "}
            <strong>Open in Steam</strong> (both need the Steam app on this computer),
            screenshots, and more games from the same developer.
          </li>
          <li>
            The app remembers your last filters and sort in this browser. The page address holds
            them too, so you can bookmark a view.
          </li>
        </ul>
      </Section>

      <Section id="sync" title="Syncing your library">
        <p>
          Sync library reads the list of games you own from Steam, then fetches
          store details and reviews for games that are new to the app and for
          games whose store data is more than 30 days old. That takes about 3
          seconds per game, so the first sync of a big library can take a while;
          later ones are quicker. Syncing only happens when you press the button.
        </p>
        <p>
          After your first sync, the app also reads your hours played from Steam once an hour
          while it's running: one small request, without store details or reviews. Steam only
          reports total hours per game, so these readings are how the app can tell which days
          you played.
        </p>
        <p>
          A <span className="label-caps rounded-md border border-accent bg-surface px-1.5 py-px text-fg">New</span> badge
          marks games released in the last six months.
        </p>
      </Section>

      <Section title="Why can't the app read my library?">
        <p>
          Store details such as genres, reviews and prices are public, so the app
          can fetch them for any game. Your list of owned games and your playtime
          are different: Steam shares them only in one of two cases.
        </p>
        <ol className="list-decimal space-y-1 pl-6">
          <li>
            Your profile's <strong>Game details</strong> are <strong>Public</strong>, or
          </li>
          <li>
            the app runs with <strong>your own Steam Web API key</strong>.
          </li>
        </ol>
        <p>
          If neither is true, Steam answers with an empty library and the sync
          stops with a message about it. Signing in through Steam doesn't change
          this: sign-in only tells the app who you are, it gives no access to
          your library. <strong>Friends only</strong> counts as private here.
        </p>
      </Section>

      <Section title="Option 1: make your game details public">
        <p>This works for everyone who signs in to the app.</p>
        <ol className="list-decimal space-y-1 pl-6">
          <li>
            In Steam, open your profile and choose <strong>Edit Profile</strong>,
            then <strong>Privacy Settings</strong>. On the web it's{" "}
            <ExtLink href="https://steamcommunity.com/my/edit/settings">
              steamcommunity.com/my/edit/settings
            </ExtLink>
            .
          </li>
          <li>
            Set <strong>My profile</strong> to <strong>Public</strong>. Steam only
            lets game details be public when the profile is.
          </li>
          <li>
            Set <strong>Game details</strong> to <strong>Public</strong>.
          </li>
          <li>
            To see your playtime in the app, leave{" "}
            <strong>Always keep my total playtime private</strong> unticked.
          </li>
          <li>
            Wait a minute for Steam to pick up the change, then press{" "}
            <strong>Sync library</strong>.
          </li>
        </ol>
        <p className="text-muted">
          Anyone can then see which games you own and how long you played them.
        </p>
      </Section>

      <Section title="Option 2: use your own Steam API key">
        <p>
          The app reads libraries with the Steam Web API key it was started with.
          Steam always shows a key's owner their own library, whatever their
          privacy settings. So if you run your own copy of the app with your own
          key, your profile and game details can stay private, even on{" "}
          <strong>Friends only</strong> or <strong>Private</strong>.
        </p>
        <ol className="list-decimal space-y-1 pl-6">
          <li>
            Get a key at{" "}
            <ExtLink href="https://steamcommunity.com/dev/apikey">
              steamcommunity.com/dev/apikey
            </ExtLink>
            . Any domain name works, for example <code>localhost</code>.
          </li>
          <li>
            The first time the app starts without a key, it asks for one and saves
            it in your computer's keychain (Windows Credential Manager, or GNOME
            Keyring or KWallet on Linux). Without a keychain it goes in{" "}
            <code>settings.json</code> in the app's data folder instead. Running the app
            from source is covered in the project's README.
          </li>
          <li>
            Sign in with the same Steam account the key belongs to and press{" "}
            <strong>Sync library</strong>.
          </li>
        </ol>
        <p className="text-muted">
          This only helps the account that owns the key. Anyone else who signs in
          to your copy still needs option 1. Keep your key to yourself: Steam's
          terms don't allow sharing it, so don't give it to someone else's copy of
          the app.
        </p>
      </Section>

      <Section title="Still not working?">
        <p>
          The same message appears when an account owns no games at all. If your
          settings are right and you own games, wait a few minutes and sync
          again: Steam can take a while to apply a privacy change.
        </p>
      </Section>

      {gameStats && (
        <Section id="game-stats" title="Game stats">
          <p>
            <a href="#stats" className="text-link hover:text-link-hover">Game stats</a> shows how much
            you played: all time, in a year, or in a range of months you pick.
          </p>
          <p>
            All time uses the totals Steam reports for each game. Steam doesn't say how many hours
            you played in a given year, so the app saves your hours played at each sync and once an
            hour while it's running, and counts the difference from one reading to the next. That
            history starts with your first sync after the update, so years before it show no hours. For those, Game stats lists the games you
            last played then, since Steam keeps that date.
          </p>
          <p>
            Hours gained between two readings are spread over the time in between. They stop at the
            date you last played the game, and the hours Steam lists for the last two weeks go in
            those two weeks. With the app running, readings are an hour apart, so the days are
            close to the truth. While it's closed, the next reading spreads the gap.
          </p>
          <p>
            The Activity squares show one day each, darker or brighter by how long you played:
            under 1 hour, 1 to 2, 2 to 4, and 4 hours or more. A year shows that year; All time and
            custom ranges show the last 12 months. Faint squares are days before your first reading.
            With the keyboard, Tab into the squares and move with the arrow keys.
          </p>
          <p>
            Each reading also saves hours per platform: Windows, macOS, Linux and Steam Deck. Steam
            counts the Steam Deck apart from Linux.
          </p>
        </Section>
      )}

      <Section id="keyboard" title="Keyboard shortcuts">
        <p>Single keys work anywhere except while typing in a box.</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
          {[
            ["/", "Search games by name"],
            ["1", "Help"],
            ["2", "Your library"],
            ["3", "Settings"],
            ...(gameStats ? [["4", "Game stats"]] : []),
            ["[  ]", "Previous and next page of games"],
          ].map(([key, what]) => (
            <div key={key} className="contents">
              <dt>
                {key.split("  ").map((k) => (
                  <kbd key={k} className="mr-1 rounded border border-line-strong bg-raised px-1.5 py-px font-mono text-sm">
                    {k}
                  </kbd>
                ))}
              </dt>
              <dd className="text-muted">{what}</dd>
            </div>
          ))}
        </dl>
        <p className="text-muted">
          The Retro DOS theme shows {gameStats ? "1 to 4" : "1, 2 and 3"} along the bottom of the screen.
        </p>
      </Section>

      <Section id="ai-assistants" title="Ask an AI assistant about your library">
        <p>
          The app can let an AI assistant read your library, so you can ask
          about it in plain words. It uses MCP (Model Context Protocol), a standard way for
          assistants to use other programs. The assistant can search your games with the same
          filters as the explorer, look up a game, see your library stats and list other
          games by a developer. It can only read: it can't change anything, start a sync or
          reach your Steam account.
        </p>
        <h4 className="font-semibold">1. Make a token</h4>
        <ol className="list-decimal space-y-1 pl-6">
          <li>
            Sign in, open <a href="#settings" className="text-link hover:text-link-hover">Settings</a>{" "}
            and open <strong>Advanced</strong> to find <strong>AI assistants (MCP)</strong>.
          </li>
          <li>
            Press <strong>Make token</strong> and copy the token straight away. The app keeps
            only a fingerprint of it, so it can't show it again. If you lose it, press{" "}
            <strong>Replace token</strong> and set up the assistant again.
          </li>
          <li>
            Note the <strong>Server address</strong> shown there, usually{" "}
            <code>http://localhost:8080/mcp</code>.
          </li>
        </ol>

        <h4 className="font-semibold">2. Connect your assistant</h4>
        <p>
          Any assistant or app that supports MCP can connect; check its documentation for where
          MCP servers are added. It needs two things:
        </p>
        <ul className="list-disc space-y-1 pl-6">
          <li>
            the <strong>Server address</strong> from Settings, as a <em>Streamable HTTP</em> (or just
            "HTTP") server, and
          </li>
          <li>
            the header <code>Authorization: Bearer &lt;your token&gt;</code>.
          </li>
        </ul>
        <p>
          Some apps can only start MCP servers as local programs (often called <em>stdio</em>{" "}
          servers), or reach remote servers only through the internet, which can't see the app on
          your computer. For those, a small helper,{" "}
          <ExtLink href="https://www.npmjs.com/package/mcp-remote">mcp-remote</ExtLink> (needs{" "}
          <ExtLink href="https://nodejs.org">Node.js</ExtLink>), passes the requests on. Many apps
          take an <code>mcpServers</code> config like this one; put in your server address and
          token:
        </p>
        <pre className="overflow-x-auto rounded-md border border-control bg-canvas px-3 py-2 font-mono text-[0.8125rem]">{`{
  "mcpServers": {
    "steamlib": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "http://localhost:8080/mcp",
               "--header", "Authorization:\${STEAMLIB_AUTH}"],
      "env": { "STEAMLIB_AUTH": "Bearer slx_your_token" }
    }
  }
}`}</pre>
        <p>Two examples:</p>
        <ul className="list-disc space-y-1 pl-6">
          <li>
            <strong>Claude Code</strong> connects over HTTP: right after you make a token, Settings
            shows a <code>claude mcp add …</code> command to paste into a terminal.
          </li>
          <li>
            <strong>Claude Desktop</strong> uses the config above: open <strong>Settings</strong>,{" "}
            <strong>Developer</strong>, <strong>Edit Config</strong>, add it and restart the app.
          </li>
        </ul>

        <h4 className="font-semibold">3. Ask</h4>
        <ul className="list-disc space-y-1 pl-6">
          <li>"Which Overwhelmingly Positive games have I never played?"</li>
          <li>"Suggest a short strategy game I own for this weekend."</li>
          <li>"What did I play most in the last two weeks?"</li>
          <li>"What's in my library from the last six months?"</li>
          <li>"Which games by the makers of my most played game don't I own?"</li>
          <li>"How many hours have I spent on Steam, and on which genres?"</li>
        </ul>

        <p className="text-muted">
          The app must be running for the assistant to reach it, and answers are as fresh as
          your last <strong>Sync library</strong>. Anyone with your token can read your
          library, so keep it to yourself; <strong>Revoke token</strong> in Settings cuts off
          every assistant using it. Each person who signs in makes their own token, which reads
          only their library.
        </p>
      </Section>
    </article>
  );
}

function Section({ id, title, children }: { id?: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4 space-y-3 panel rounded-xl border border-line bg-surface px-6 py-5">
      <h3 className="heading text-lg">{title}</h3>
      {children}
    </section>
  );
}

function ExtLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="text-link hover:text-link-hover">
      {children}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
