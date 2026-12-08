import { closeAll } from "./browser.js";
import { login } from "./login.js";
import { getProvider, isProviderId } from "./providers/index.js";
import { startServer } from "./server.js";

const [command, ...args] = process.argv.slice(2);

const HELP = `web-llm-bridge

Usage:
  npm run serve                 Start the local OpenAI-compatible API (default port 3210)
  npm run login -- <provider>   Open a browser once and save the session (gemini | chatgpt)
  npm run ask -- <provider> "prompt"
                                Ask once from the terminal, without the server

Providers: gemini (gemini-web), chatgpt (chatgpt-web)
`;

async function main(): Promise<void> {
  switch (command) {
    case "serve":
      startServer();
      process.on("SIGINT", async () => {
        await closeAll();
        process.exit(0);
      });
      break;
    case "login":
      await login(args[0]);
      break;
    case "ask": {
      const providerId = args[0];
      if (!providerId || !isProviderId(providerId)) throw new Error('Usage: npm run ask -- <gemini|chatgpt> "prompt"');
      const prompt = args.slice(1).join(" ");
      if (!prompt) throw new Error("Missing prompt.");
      const answer = await getProvider(providerId).ask([{ role: "user", content: prompt }]);
      console.log(answer);
      await closeAll();
      break;
    }
    default:
      console.log(HELP);
  }
}

main().catch(async (error) => {
  console.error(error instanceof Error ? error.message : error);
  await closeAll();
  process.exitCode = 1;
});
