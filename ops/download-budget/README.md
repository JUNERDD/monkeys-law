# Download budget guard

The scheduled Worker `monkeys-law-download-budget` can pause player downloads and mirror uploads when shared Cloudflare R2 usage approaches the account allowance. It runs every minute and reads the account sampler's `BudgetAlarm.inspect()` result through the `ACCOUNT_USAGE` binding. It has no HTTP entry point. GitHub Releases and the multiplayer service operate independently of the download hostname.

| Account measure                             | Pause threshold     |
| ------------------------------------------- | ------------------- |
| Class A operations in the R2 billing period | 900,000             |
| Class B operations in the R2 billing period | 9,000,000           |
| Current stored objects across the account   | 9,000,000,000 bytes |

The guard also checks projected operations. For each class, it adds operations from the most recent ten minutes to the billing-period total. Reaching any threshold triggers a pause. Other applications using this account contribute to those figures. Reported usage can lag, and blocking downloads leaves stored objects and other applications' traffic billable. These thresholds provide headroom but cannot guarantee a maximum invoice. [R2 pricing and account allowances](https://developers.cloudflare.com/r2/pricing/)

The one-minute schedule amounts to 43,200 scheduled invocations in a 30-day month. A healthy check reads the shared sampler once, the private KV namespace twice, the R2 marker once and the WAF rule once. It reuses the account inventory. Status writes occur on state changes or at the hourly checkpoint. Worker invocations, Durable Object requests and KV operations have their own plan allowances. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)

## Provision and deploy

1. In the `monkeyslaw.cc` zone, create a disabled custom WAF rule in the `http_request_firewall_custom` phase. Set its reference to `ml_download_budget_pause`, its action to `block` and its expression to exactly `(http.host eq "downloads.monkeyslaw.cc")`. Keep the bucket's managed `r2.dev` URL disabled so all public downloads pass through this rule. [Cloudflare custom rules](https://developers.cloudflare.com/waf/custom-rules/)
2. Create a dedicated, private Workers KV namespace for `GUARD_STATE`. Bind `DOWNLOADS` to the `monkeys-law-releases` R2 bucket. The `ACCOUNT_USAGE` binding references the existing sampler's `BudgetAlarm` class in the same account. This Worker reads the sampler through RPC.
3. Create a runtime token with **Zone WAF → Edit** restricted to the `monkeyslaw.cc` zone. Store it as the Worker secret `WAF_TOKEN`. The download mirror uses separate credentials limited to the game bucket.
4. Copy the configuration template to the ignored directory below. Replace the placeholder account, zone, KV namespace, ruleset and rule IDs in that private copy. Keep the one-minute Cron, empty route list and disabled `workers.dev` and preview URLs.

```sh
mkdir -p tmp/download-budget
cp -n ops/download-budget/wrangler.example.jsonc tmp/download-budget/wrangler.jsonc
wrangler deploy --dry-run --config tmp/download-budget/wrangler.jsonc --outdir tmp/download-budget/bundle
```

For the first production deployment, point `guard_secrets_file` at a permission-restricted file from your secret manager containing just `WAF_TOKEN`, in Wrangler's JSON or dotenv format. The deployer authenticates with its own Cloudflare credentials.

```sh
wrangler deploy --config tmp/download-budget/wrangler.jsonc --secrets-file "$guard_secrets_file"
```

Check the Worker trigger, bindings and runtime logs after deployment. Its regular samples appear in the `status` record in the private KV namespace.

## When downloads pause

The guard stores a sticky `pause` record in `GUARD_STATE` and writes a generic `budget/paused.json` object in the game bucket. CI checks that object through the authenticated R2 API before mirroring. The guard enables the game hostname's block rule and checks for an HTTP 403 at `/latest.json`. Keep usage totals, identifiers and recovery details in the private KV namespace and logs. The R2 object carries only a public-safe pause signal.

A healthy sample needs usage from the current billing period within two minutes and a storage inventory within 65 minutes. If the sampler becomes unavailable, a previously low sample from the last five minutes can give up to three minutes of grace in the same billing period. Unverified controls or exhausted grace trigger a protective pause. A `pause_incomplete` status records failed steps for the next scheduled retry.

### Resume manually

1. Inspect the `pause` and `status` records and the Worker's logs. Resolve the recorded cause. While downloads remain blocked, check that `status.state` is `paused` and `status.recoveryReady` is true. Verify a fresh account sample with headroom below **each** threshold. Projected Class A must be under 720,000, projected Class B under 7,200,000 and current storage under 7,200,000,000 bytes. The persisted status can be up to an hour old, so also confirm the current sampler readings.
2. Once an operator has explicitly chosen to reopen downloads, temporarily suspend only the game's one-minute Cron trigger. Leave the WAF rule enabled and allow the last invocation and the trigger change to settle. Cron changes can take several minutes to propagate. [Cloudflare Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)
3. Through R2, delete `budget/paused.json` from `monkeys-law-releases`. Delete the `pause` and `status` keys from the game's private guard KV namespace. Verify the keys and the R2 marker have cleared before proceeding.
4. Disable the exact `ml_download_budget_pause` WAF rule as the final reopening step. Restore the game's `* * * * *` Cron and confirm a fresh healthy `status`. Leave `r2.dev` disabled.
5. Fetch the landing page and `/latest.json` without credentials and request a byte range from each public installer. Rerun **Mirror desktop downloads** on `main` if a release was waiting during the pause. [Public downloads](https://downloads.monkeyslaw.cc/)
