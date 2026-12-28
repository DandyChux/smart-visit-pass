import { fileURLToPath } from "node:url";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

// https://vite.dev/config/
export default defineConfig({
	plugins: [svelte()],
	build: {
		rolldownOptions: {
			input: {
				index: fileURLToPath(new URL("./index.html", import.meta.url)),
				launch: fileURLToPath(
					new URL("./launch.html", import.meta.url),
				),
				pass: fileURLToPath(new URL("./pass.html", import.meta.url)),
			},
		},
	},
	resolve: {
		alias: {
			"~": projectRoot,
		},
	},
});
