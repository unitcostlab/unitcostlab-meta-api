import type { JobBoardVerifyInput, JobBoardVerifyOutput, RemoteBoundaryProfile } from './schema.js';

export const US_STATES: Record<string, string> = {
  AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado',
  CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho',
  IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
  ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi',
  MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
  NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma',
  OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota',
  TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington',
  WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', DC: 'District of Columbia',
};

const stateCodes = new Map(Object.entries(US_STATES).map(([code, state]) => [state.toLowerCase(), code]));
const countryNames = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
export function countryName(code: string) {
  if (!/^[A-Z]{2}$/.test(code) || ['ZZ', 'EU', 'UN', 'XA', 'XB'].includes(code)) return;
  return countryNames.of(code);
}
const stateName = new RegExp('\\b(' + Object.values(US_STATES).join('|') + '|[a-z]{2})\\b', 'gi');
const countries: Array<[string, RegExp]> = [
  ['US', /\bunited states(?: of america)?\b/i],
  ['CA', /\b(?:canada|canadian residents)\b/i],
  ['GB', /\b(?:united kingdom|great britain|UK|GB)\b/i],
  ['DE', /\b(?:germany|deutschland)\b/i], ['IE', /\bireland\b/i], ['IN', /\bindia\b/i],
  ['AU', /\baustralia\b/i], ['SG', /\bsingapore\b/i], ['ES', /\bspain\b/i],
  ['FR', /\bfrance\b/i], ['PL', /\bpoland\b/i], ['NL', /\bnetherlands\b/i],
  ['IT', /\bitaly\b/i], ['AT', /\baustria\b/i], ['PT', /\bportugal\b/i], ['CH', /\bswitzerland\b/i],
  ['NZ', /\bnew zealand\b/i], ['TW', /\btaiwan\b/i], ['HK', /\bhong kong\b/i], ['KR', /\bsouth korea\b/i],
  ['SE', /\bsweden\b/i], ['PH', /\bphilippines\b/i], ['ZA', /\bsouth africa\b/i], ['BE', /\bbelgium\b/i],
  ['JP', /\bjapan\b/i], ['CN', /\bchina\b/i], ['BR', /\bbrazil\b/i], ['MX', /\bmexico\b/i],
  ['EU', /\b(?:european union|EU)\b/i], ['EMEA', /\bEMEA\b/i],
];
const exclusion = /\b(?:excluding|except(?: for)?|excludes?|ineligible in|not (?:available|eligible|hiring) in|(?:do not|cannot|unable to) (?:hire|employ)(?: candidates)? (?:in|from))\b\s*:?\s*/i;
const namedState = (s: string) => stateCodes.get(s.toLowerCase()) ?? (Object.hasOwn(US_STATES, s) ? s : null);

// JSON-LD Country names have an explicit type. Unlike free text, "CA" here
// means Canada and not California. Keep the work area separate from the office.
const englishRegions = new Map<string, string>();
function countryCode(name: string) {
  if (/^(?:UK|U\.K\.|Great Britain)$/i.test(name)) return 'GB';
  if (/^(?:USA|U\.S\.(?:A\.)?|United States of America)$/i.test(name)) return 'US';
  if (countryName(name.toUpperCase())) return name.toUpperCase();
  // At most 26² region codes, independent of the supplied documents.
  if (!englishRegions.size) {
    for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
      const code = String.fromCharCode(a, b);
      const label = countryName(code);
      if (label && code !== 'UK') englishRegions.set(label.toLowerCase(), code);
    }
  }
  return englishRegions.get(name.toLowerCase());
}

export function parseApplicantArea(requirements: unknown[], mode: string) {
  if (!requirements.length) return;
  const countries = new Set<string>();
  const states = new Set<string>();
  let incomplete = requirements.length > 15;
  for (const item of requirements.slice(0, 15)) {
    const row = item && typeof item === 'object' ? item as Record<string, unknown> : {};
    const label = typeof item === 'string' ? item : row.name;
    const name = typeof label === 'string' && label.length <= 120 ? label.trim() : '';
    const type = row['@type'];
    const kind = typeof type === 'string' ? type.split('/').at(-1) : undefined;
    if (kind === 'State') {
      const code = namedState(name) ?? namedState(name.toUpperCase());
      if (code) states.add(code);
      else incomplete = true;
    } else if (kind === 'Country' || (type == null && name.length > 2)) {
      const code = countryCode(name);
      if (code && (type != null || !namedState(name))) countries.add(code);
      else incomplete = true;
    } else incomplete = true;
  }
  if (states.size) {
    if (countries.has('US')) incomplete = true; // state list vs. all US residents
    countries.add('US');
  }
  return { countries: [...countries], states: [...states], mode, incomplete };
}

export function applyApplicantArea(profile: RemoteBoundaryProfile, area: NonNullable<ReturnType<typeof parseApplicantArea>>) {
  const differs = (text: string[], structured: string[]) => text.length > 0 &&
    (text.length !== structured.length || text.some(code => !structured.includes(code)));
  const conflict = differs(profile.allowed_countries, area.countries) ||
    (area.states.length && differs(profile.allowed_us_states, area.states)) ||
    area.countries.some(code => profile.excluded_countries.includes(code)) ||
    area.states.some(code => profile.excluded_us_states.includes(code));
  profile.allowed_countries = area.countries;
  if (area.states.length) profile.allowed_us_states = area.states;
  if (area.countries.length) profile.evidence_snippets.push('applicant_countries:' + area.countries.join('/'));
  if (area.states.length) profile.evidence_snippets.push('applicant_states:' + area.states.join('/'));
  if (profile.work_mode.startsWith('REMOTE_') || (profile.work_mode === 'UNSPECIFIED' && /\b(?:remote|telecommute)\b/i.test(area.mode))) {
    if (profile.allowed_us_states.length || profile.excluded_us_states.length) profile.work_mode = 'REMOTE_STATE_RESTRICTED';
    else if (area.countries.length) profile.work_mode = 'REMOTE_COUNTRY_RESTRICTED';
  }
  if (area.incomplete) return 'APPLICANT_AREA_UNCLEAR';
  if (conflict) return 'APPLICANT_AREA_CONFLICT';
}

function collectStates(text: string, target: Set<string>) {
  for (const m of text.matchAll(stateName)) {
    const code = namedState(m[0]);
    if (code) target.add(code);
  }
}

function collectCountries(text: string, target: Set<string>) {
  // Lowercase "us" in "join us" is not a country.
  if (/\bUSA?\b/.test(text) || /\bus[- ]only\b/i.test(text)) target.add('US');
  for (const [code, pattern] of countries) {
    if (pattern.test(text)) target.add(code);
  }
}

// Only treat places named in a location/eligibility clause as work boundaries.
// A company description can mention customers, offices and markets on every continent.
export function extractRemoteBoundaries(text: string, location = ''): RemoteBoundaryProfile {
  const body = (location + '\n' + text).slice(0, 24_000)
    .replace(/\bU\.S\.(?:A\.)?/gi, 'US').replace(/\bU\.K\./gi, 'UK');
  const allowed = new Set<string>();
  const excluded = new Set<string>();
  const states = new Set<string>();
  const banned = new Set<string>();
  const lines = body.split(/[.;\n]/);
  for (const [index, line] of lines.entries()) {
    const parts = line.split(exclusion, 2);
    const scope = parts[0]!;
    const exceptions = parts[1]?.slice(0, 180);
    if (exceptions) {
      collectStates(exceptions, banned);
      collectCountries(exceptions, excluded);
    }
    const eligibility = scope.match(/\b(?:remote(?:ly)?(?:\s+(?:within|from|in))?|eligible(?: countries)?\s*:|(?:must|required to) (?:be (?:located|based)|reside|live|work) (?:in|within)|(?:based|located|residing) in|(?:residents?|applicants?|candidates?) (?:of|in|from)|anywhere in\b)\s*[-–—:( ]*([^;]{1,160})/i);
    if (index === 0) collectCountries(scope, allowed);
    else if (eligibility) {
      // Stop before unrelated clauses such as "remote team with customers in Canada".
      const phrase = eligibility[1]!.split(/\b(?:team|company|first|office|customers?|clients?|markets?|benefits?|experience|we|with|but)\b/i, 1)[0]!;
      collectCountries(phrase, allowed);
    }
    if (/\b(?:US|USA|United States|Canada|UK|Germany|Australia|India)[- ]only\b/i.test(scope)) {
      for (const match of scope.matchAll(/\b(?:US|USA|United States|Canada|UK|Germany|Australia|India)[- ]only\b/gi)) {
        collectCountries(match[0], allowed);
      }
    }
    const list = scope.match(/(?:\b(?:eligible|allowed|permitted|approved|hiring) (?:US )?states?\b\s*:?|\b(?:states?|eligible)\s*:|\b(?:remote\s*[-–—:]?\s*)?(?:US|United States)(?: only)?\s*\(|\b(?:must|required to) (?:be (?:located|based)|reside|live|work) in\s+)(.{1,180})/i);
    if (list) collectStates(list[1]!.split(')', 1)[0]!, states);
    const residents = scope.match(/\b(?:limited to|open (?:only )?to|only|must be) residents? of\s+(.{1,180})/i);
    if (residents) collectStates(residents[1]!, states);
    if (/\b(?:remote|telecommute)\b/i.test(scope)) {
      const restricted = scope.match(/\b(?:remote|telecommute)\s+only\s+(?:in|from|within)\s+(.{1,160})/i);
      if (restricted) collectStates(restricted[1]!.split(/\b(?:with|customers?|team|clients?|but)\b/i, 1)[0]!, states);
      const single = scope.match(/\b(?:remote|telecommute)\s*[-–—:]?\s*(?:US[- ]+)?([A-Za-z ]{2,25})\s+only\b/i);
      if (single) collectStates(single[1]!, states);
    }
  }
  if (states.size && !allowed.size) allowed.add('US');
  const zones = new Set<string>();
  for (const match of body.matchAll(/\b(?:(?:UTC|GMT)[+−-]\d{1,2}(?::[0-5]\d)?|EST|EDT|CST|CDT|MST|MDT|PST|PDT|CET|CEST|BST|AEST|(?:Eastern|Pacific|Central|Mountain) (?:Standard |Daylight )?[Tt]ime)\b/g)) {
    if (zones.size < 8) zones.add(match[0]);
  }
  const modeText = body.replace(/\bno (?:on[- ]?site|hybrid) (?:requirement|days?|work)\b/gi, '');
  const days = modeText.match(/\b([1-5])\s*days?\s*(?:(?:\/|per)\s*week\s*)?(?:in (?:the )?office|in[- ]office|on[- ]?site)\b/i)
    ?? (/\bhybrid\b/i.test(modeText) && modeText.match(/\b([1-5])\s*days?\s*(?:\/|per)\s*week\b/i));
  const hybrid = /\bhybrid\b/i.test(modeText) || Boolean(days);
  const onsite = /\b(?:on[- ]?site|in[- ]office only|in[- ]person only|not (?:a )?remote|no remote (?:work|option))\b/i.test(modeText);
  const remote = /\b(?:remote|work from home|telecommute|anywhere in|work from anywhere)\b/i.test(modeText);
  const worldwide = /\b(?:worldwide|work from anywhere(?! in)|remote global|global remote)\b/i.test(modeText);
  const auth = /\b(?:work authou?rization|authori[sz]ed to work|no (?:visa )?sponsorship|unable to sponsor|US citizenship)\b/i
    .test(body.replace(/\b(?:no work authorization (?:is )?(?:required|needed)|work authorization (?:is )?not required)\b/gi, ''));

  let mode: RemoteBoundaryProfile['work_mode'] = 'UNSPECIFIED';
  if (hybrid) mode = 'HYBRID';
  else if (onsite) mode = 'ONSITE';
  else if (remote) {
    if (states.size || banned.size) mode = 'REMOTE_STATE_RESTRICTED';
    else if (allowed.size || excluded.size) mode = 'REMOTE_COUNTRY_RESTRICTED';
    else if (zones.size) mode = 'REMOTE_TIMEZONE_RESTRICTED';
    else if (worldwide) mode = 'REMOTE_GLOBAL';
  }
  return {
    work_mode: mode, allowed_countries: [...allowed], excluded_countries: [...excluded],
    allowed_us_states: [...states], excluded_us_states: [...banned],
    timezone_constraints: [...zones], hybrid_days_per_week: days ? Number(days[1]) : null,
    work_authorization_required: auth,
    evidence_snippets: [
      allowed.size && 'countries:' + [...allowed].join('/'), excluded.size && 'excluded:' + [...excluded].join('/'),
      states.size && 'states:' + [...states].join('/'), banned.size && 'excluded_states:' + [...banned].join('/'),
      zones.size && 'timezone:' + [...zones].join('/'), auth && 'work_authorization_required',
    ].filter((s): s is string => typeof s === 'string'),
  };
}

export function locationFit(input: JobBoardVerifyInput, boundaries?: RemoteBoundaryProfile): JobBoardVerifyOutput['decision']['location_fit'] {
  const state = input.applicant_us_state;
  const country = input.applicant_country ?? (state ? 'US' : undefined);
  if (!country) return 'NOT_REQUESTED';
  if (!boundaries) return 'UNKNOWN';
  const { allowed_countries: allowed, excluded_countries: excluded, allowed_us_states: states, excluded_us_states: banned } = boundaries;
  if (allowed.some(c => excluded.includes(c)) || states.some(c => banned.includes(c))) return 'UNKNOWN';
  if (excluded.includes(country) || (state && banned.includes(state))) return 'OUTSIDE_LISTED_AREA';
  if (allowed.length && !allowed.includes(country)) {
    return allowed.some(c => c === 'EU' || c === 'EMEA') ? 'UNKNOWN' : 'OUTSIDE_LISTED_AREA';
  }
  if (country === 'US' && (states.length || banned.length)) {
    if (!state) return 'UNKNOWN';
    if (states.length) return states.includes(state) ? 'WITHIN_LISTED_AREA' : 'OUTSIDE_LISTED_AREA';
  }
  if (allowed.includes(country) || boundaries.work_mode === 'REMOTE_GLOBAL') return 'WITHIN_LISTED_AREA';
  return 'UNKNOWN';
}
