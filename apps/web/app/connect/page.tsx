import { getMe } from "../../lib/profile.ts";
import { env } from "cloudflare:workers";
import { pages, strings } from "../../lib/i18n.ts";
import { SPOTS } from "../../lib/tips.ts";
import { PageHead } from "../ui.tsx";
import { CopyButton } from "../copy-button.tsx";
import { core } from "../../lib/core.ts";
import { sessionToken } from "../../lib/session.ts";
import { TokenForm } from "./token-form.tsx";
import { WebhookForm } from "./webhook-form.tsx";
import { EVENT_KINDS, SCOPES, type WebhookView } from "@cdl/contracts";
import { moderates } from "../../lib/view-as.ts";
import { titled } from "../../lib/page-title.ts";
import { shownOnce } from "../../lib/shown-once.ts";
import { DEVELOPER_PAGE, REPOSITORY } from "../../lib/site.ts";
import { readerLocale } from "../../lib/reader-locale.ts";

export const generateMetadata = titled((t) => t.connectTitle);

/** How to plug an AI assistant into the library. Public: nothing here is secret. */
export default async function ConnectPage({
	searchParams,
}: {
	searchParams: Promise<{ webhook?: string; code?: string; token?: string }>;
}) {
	const { webhook: webhookFlash, code, token } = await searchParams;
	const locale = await readerLocale();
	const t = strings(locale);
	const base =
		process.env.NODE_ENV !== "production"
			? "http://localhost:8788"
			: ((env as unknown as { MCP_URL?: string }).MCP_URL ?? "");
	const mcpUrl = `${base}/mcp`;
	const appBase =
		process.env.NODE_ENV !== "production"
			? "http://localhost:3000"
			: ((env as unknown as { APP_URL?: string }).APP_URL ?? "");
	const apiBase = `${appBase}/api/v1`;
	// Signed-in members may mint a personal token; everyone may read the docs.
	const me = (await sessionToken()) ? (await getMe()).body : null;
	const hooks = me
		? ((await core<{ webhooks: WebhookView[] }>("/v1/me/webhooks")).body
				?.webhooks ?? [])
		: [];

	const command = `claude mcp add --transport http library ${mcpUrl}`;
	const editorConfig = JSON.stringify(
		{ mcpServers: { library: { url: mcpUrl } } },
		null,
		2,
	);
	const apps = pages(locale).connect.apps({ command, editorConfig });
	const copyLabels = { copy: t.copy, copied: t.copied };

	return (
		<main className="narrow connect">
			<PageHead title={t.connectHeading} />
			<img
				className="tip-picture page-picture"
				src={SPOTS.connect}
				alt=""
				width={320}
				height={320}
			/>
			<p className="connect-lead">{t.connectIntro}</p>

			{/* Why bother, first: what saying a sentence spares you. */}
			<section aria-labelledby="say">
				<h2 id="say">{t.connectSayTitle}</h2>
				<p className="muted">{t.connectSayHint}</p>
				<ul className="connect-say">
					{t.connectExamples.map((line) => (
						<li key={line}>{line}</li>
					))}
				</ul>
			</section>

			{/* The one thing anybody comes here to fetch. */}
			<div className="connect-address">
				<span className="connect-label">{t.connectAddress}</span>
				<CopyButton value={mcpUrl} labels={copyLabels} />
			</div>

			<h2>{t.connectSetUp}</h2>
			<div className="connect-apps">
				{apps.map((app) => (
					<section key={app.name} className="connect-app">
						<h3>{app.name}</h3>
						<ol className="connect-steps">
							{app.steps.map((step) => (
								<li key={step.text}>
									<p>{step.text}</p>
									{step.address ? (
										<CopyButton value={mcpUrl} labels={copyLabels} />
									) : null}
									{step.code ? (
										<CopyButton value={step.code} block labels={copyLabels} />
									) : null}
								</li>
							))}
						</ol>
					</section>
				))}
			</div>

			<div className="connect-limits">
				<section>
					<h2>{t.connectCan}</h2>
					<ul className="connect-can">
						{t.assistantCan.map((line) => (
							<li key={line}>{line}</li>
						))}
					</ul>
				</section>
				<section>
					<h2>{t.connectCannot}</h2>
					<ul className="connect-cannot">
						{t.assistantCannot.map((line) => (
							<li key={line}>{line}</li>
						))}
					</ul>
				</section>
			</div>
			<p className="callout">{t.connectManage}</p>

			<div className="connect-developers">
				<h2 id="developers">{t.connectDevelopers}</h2>
				<p className="muted">{t.connectDevelopersIntro}</p>
				{/* Everything a developer needs, in one place; the detail follows. */}
				<ul className="connect-dev-links">
					<li>
						<strong>{t.apiTitle}</strong>:{" "}
						<a href="/api/v1/openapi.json">{t.apiSpec}</a>, {t.devApiAuth} (
						<a href="#tokens">{t.tokenTitle}</a>)
					</li>
					<li>
						<strong>{t.devMcp}</strong>: <code dir="ltr">{mcpUrl}</code>,{" "}
						{t.devMcpAuth}
					</li>
					<li>
						<strong>WebMCP</strong>: {t.devWebmcp}
					</li>
					<li>
						<strong>{t.webhooksTitle}</strong>:{" "}
						<a href="#webhooks">{t.devWebhooks}</a>
					</li>
					<li>
						<strong>{t.devSource}</strong>: <a href={REPOSITORY}>GitHub</a>
					</li>
					<li>
						<a href={DEVELOPER_PAGE}>{t.devPage}</a>
					</li>
				</ul>

				<section className="connect-dev">
					<h3 id="api">{t.apiTitle}</h3>
					<p>{t.apiIntro}</p>
					<p>
						<code dir="ltr">{apiBase}</code> ·{" "}
						<a href="/api/v1/openapi.json">{t.apiSpec}</a>
					</p>
					<pre dir="ltr" tabIndex={0}>
						<code>{`curl -H "Authorization: Bearer $TOKEN" "${apiBase}/search?q=oz"`}</code>
					</pre>
				</section>

				<section className="connect-dev">
					<h3 id="tokens">{t.tokenTitle}</h3>
					<p>{t.tokenIntro}</p>
					{me ? (
						<TokenForm
							scopes={SCOPES.map((scope) => ({
								name: scope,
								description: t.scopes[scope],
							}))}
							moderator={moderates(me.role)}
							made={await shownOnce("token")}
							failure={token === "failed"}
							labels={{
								name: t.tokenName,
								create: t.tokenCreate,
								shownOnce: t.tokenShownOnce,
								copy: t.tokenCopy,
								copied: t.tokenCopied,
								failed: t.tokenFailed,
								moderatorOnly: t.moderatorsOnly,
							}}
						/>
					) : (
						<p>
							<a href="/login">{t.tokenSignIn}</a>
						</p>
					)}
				</section>

				<section className="connect-dev">
					<h3 id="webhooks">{t.webhooksTitle}</h3>
					<p>{t.webhooksIntro}</p>
					<pre dir="ltr" tabIndex={0}>
						<code>{`POST <your url>
x-cdl-event: loan.accepted
x-cdl-delivery: <event id>
x-cdl-signature: t=<unix seconds>,v1=<hex HMAC-SHA256(secret, t + "." + body)>

{"id":"…","kind":"loan.accepted","data":{"loanId":"…","copyId":"…"},"createdAt":…}`}</code>
					</pre>
					<p className="muted">
						{t.webhooksReplay(`${apiBase}/events?since=<event id>`)}
					</p>
					{webhookFlash === "ok" ? (
						<p className="callout">{t.webhookPingOk}</p>
					) : null}
					{webhookFlash === "failed" ? (
						<p className="callout callout-warn">
							{t.webhookPingFailed(code ?? "")}
						</p>
					) : null}
					{webhookFlash === "removed" ? (
						<p className="callout">{t.webhookRemoved}</p>
					) : null}
					{hooks.length ? (
						<ul className="hooks">
							{hooks.map((hook) => (
								<li key={hook.id}>
									<div>
										<code dir="ltr">{hook.url}</code>
										<div className="muted">
											{hook.kinds.length === EVENT_KINDS.length
												? t.webhookAll
												: hook.kinds.join(", ")}
											{hook.lastAt
												? ` · ${t.webhookLast(hook.lastStatus, hook.lastAt, locale)}`
												: ""}
											{hook.disabledAt ? ` · ${t.webhookDisabled}` : ""}
										</div>
									</div>
									<div className="actions">
										<form
											action={`/api/me/webhooks/${hook.id}`}
											method="post"
											className="inline"
										>
											<input type="hidden" name="action" value="test" />
											<button type="submit" className="quiet">
												{t.webhookTest}
											</button>
										</form>
										<form
											action={`/api/me/webhooks/${hook.id}`}
											method="post"
											className="inline"
										>
											<input type="hidden" name="action" value="delete" />
											<button type="submit" className="link">
												{t.webhookRemove}
											</button>
										</form>
									</div>
								</li>
							))}
						</ul>
					) : null}
					{me ? (
						<WebhookForm
							kinds={EVENT_KINDS}
							made={await shownOnce("webhook-secret")}
							failure={webhookFlash === "refused"}
							labels={{
								url: t.webhookUrl,
								kinds: t.webhookKinds,
								allKinds: t.webhookAllHint,
								create: t.webhookCreate,
								secretOnce: t.webhookSecretOnce,
								copy: t.tokenCopy,
								copied: t.tokenCopied,
								failed: t.webhookFailed,
								done: t.webhookDone,
							}}
						/>
					) : null}
				</section>
			</div>
		</main>
	);
}
