const HOST = 'downloads.monkeyslaw.cc';
const EXPRESSION = `(http.host eq "${HOST}")`;
const REF = 'ml_download_budget_pause';

// Only fixed diagnostics cross the logging boundary. A provider error body can
// contain account context, and the rule definition can include private metadata.
async function api(env, fetcher, path, method, body) {
  let response;
  try {
    response = await fetcher(`https://api.cloudflare.com/client/v4${path}`, {
      method,
      redirect: 'manual',
      headers: { Authorization: `Bearer ${env.WAF_TOKEN}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new Error('waf_unreachable');
  }
  if (!response.ok) throw new Error(`waf_http_${response.status}`);
  const data = await response.json().catch(() => null);
  if (data?.success !== true) throw new Error('waf_api_failure');
  return data.result;
}

function rulesetPath(env) {
  return `/zones/${encodeURIComponent(env.CF_ZONE_ID)}/rulesets/${encodeURIComponent(env.WAF_RULESET_ID)}`;
}

export async function readBlockRule(env, fetcher) {
  const path = rulesetPath(env);
  const ruleset = await api(env, fetcher, path, 'GET');
  const rule = ruleset?.rules?.find((item) => item.id === env.WAF_RULE_ID);
  if (
    ruleset?.id !== env.WAF_RULESET_ID ||
    ruleset.phase !== 'http_request_firewall_custom' ||
    rule?.ref !== REF ||
    rule.action !== 'block' ||
    rule.expression !== EXPRESSION ||
    typeof rule.enabled !== 'boolean'
  )
    throw new Error('waf_target_mismatch');
  return rule;
}

export async function confirmBlock(env, fetcher, knownRule) {
  const path = rulesetPath(env);
  const rule = knownRule ?? (await readBlockRule(env, fetcher));
  if (!rule.enabled) {
    const { action, expression, ref, description, action_parameters, logging } = rule;
    await api(env, fetcher, `${path}/rules/${encodeURIComponent(env.WAF_RULE_ID)}`, 'PATCH', {
      action,
      expression,
      ref,
      description,
      action_parameters,
      logging,
      enabled: true,
    });
    if (!(await readBlockRule(env, fetcher)).enabled) throw new Error('waf_not_enabled');
  }
  let response;
  try {
    response = await fetcher(`https://${HOST}/latest.json`, {
      method: 'HEAD',
      redirect: 'manual',
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new Error('public_probe_failed');
  }
  if (response.status !== 403) throw new Error('public_block_unconfirmed');
}
