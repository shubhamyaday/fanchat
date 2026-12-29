// Public pages Google Play asks for. They describe what the app does today:
// when that changes (a new video or payment provider, say), change these and raise TERMS_VERSION in shared/engine.js.
import { TERMS_VERSION } from '../shared/engine.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const updated = new Date(TERMS_VERSION).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

export const PAGES = {
  privacy: { title: 'Privacy policy', body: ({ operator, contact }) => `
<p>${operator} runs Fanchat. This page says what we collect, why, who sees it and how to have it erased. We don't sell your data, show ads or use tracking tools.</p>
<h2>What we collect</h2>
<ul>
<li><b>Your account:</b> name, username and password. Passwords are stored scrambled, so we can't read them. Hosts can add a topic, a description and a picture.</li>
<li><b>Your lines and calls:</b> which lines you join, the question you write, and whether a call finished.</li>
<li><b>Photos:</b> one picture of both people, taken in the last five seconds of a finished call.</li>
<li><b>Safety:</b> people you block, and reports you send or that are about you.</li>
<li><b>Alerts:</b> if you turn them on, an address from your browser's alert service so we can reach your device.</li>
<li><b>Connection details:</b> your network (IP) address. We use it briefly to stop abuse, and our hosting company may keep it in its logs.</li>
</ul>
<h2>Camera and microphone</h2>
<p>We use them only for your calls and the camera check before a call. <b>We don't record calls.</b> Video and sound go between the two devices, encrypted. A direct call can reveal your network address to the other person's device. We save only the photo at the end.</p>
<h2>Who can see what</h2>
<ul>
<li><b>Everyone:</b> a host's name, username, picture, topic, description and the length of their line.</li>
<li><b>The host you queue for:</b> your name, username and question.</li>
<li><b>The person you called:</b> the photo. They can download and share it, and we can't take back copies they've saved.</li>
<li><b>Our safety team:</b> reports, with the names, usernames and question involved.</li>
<li><b>Companies that help us run Fanchat:</b> our hosting company, Google (to help connect calls) and your browser's alert service.</li>
<li><b>Authorities:</b> when the law requires it, or to protect someone from serious harm.</li>
</ul>
<h2>How long we keep it</h2>
<ul>
<li>Your question is erased when you leave the line or your call ends, unless there is a photo. Then it stays with the photo.</li>
<li>Your account and photos stay until you delete your account. Either person deleting their account removes the shared photo for both.</li>
<li>Reports are kept for up to one year after we close them, even if the reported account is deleted, so that banned people can't simply start again.</li>
<li>Backups held by our hosting company may contain deleted data for a short time until they are replaced.</li>
</ul>
<h2>Your choices</h2>
<p>You can change your details in the app and <a href="/delete-account">delete your account</a> at any time. To get a copy of your data, correct it, withdraw your consent or make a complaint, ${contact('contact us')}. If you're in India, you can also complain to the Data Protection Board of India.</p>
<h2>Age</h2>
<p>Fanchat is only for people aged 18 or over. If we learn that someone is younger, we delete their account.</p>
<h2>Where data is kept</h2>
<p>Our servers may be outside your country.</p>
<h2>Changes</h2>
<p>If we change this policy in a way that matters, the app will ask you to accept it again.</p>` },

  terms: { title: 'Terms of use', body: ({ operator, contact }) => `
<p>These terms are an agreement between you and ${operator}, which runs Fanchat. By creating an account you accept them.</p>
<h2>Who can use Fanchat</h2>
<p>You must be 18 or over. Use your own account, keep your password private, and don't pretend to be someone else. Hosts must be the person they say they are, or be authorised by them.</p>
<h2>What isn't allowed</h2>
<ul>
<li><b>Any sexual content, contact or exploitation involving anyone under 18.</b> See our <a href="/child-safety">child safety standards</a>.</li>
<li>Nudity or sexual content of any kind.</li>
<li>Harassment, threats, hate, or encouraging violence or self-harm.</li>
<li>Sharing someone's private information.</li>
<li>Spam, scams or selling anything illegal.</li>
<li>Recording or sharing a call without the other person's permission.</li>
<li>Trying to break, overload or get around the app.</li>
</ul>
<h2>Lines and calls</h2>
<p>Joining a line is free. Hosts choose when to go live and when to stop, so a place in line isn't a promise of a call. Either person can end a call at any time.</p>
<h2>Photos</h2>
<p>By finishing a call you agree to one photo of you both being taken and given to both of you. To avoid it, leave before the countdown ends. Don't use the photo to suggest that the other person supports a product, party or cause.</p>
<h2>What you write and show</h2>
<p>It stays yours. You let us store and show it only as needed to run Fanchat.</p>
<h2>Reports and enforcement</h2>
<p>You can report or block anyone in the app. We review reports and may remove content, or suspend or close accounts that break these terms. If you think we got it wrong, ${contact('contact us')}.</p>
<h2>Our responsibility</h2>
<p>We work to keep Fanchat running and safe, but we can't promise that it will always be available or free of faults, and we aren't responsible for what other users say or do. Nothing here limits rights that the law doesn't allow to be limited.</p>
<h2>Ending this agreement</h2>
<p>You can stop at any time by <a href="/delete-account">deleting your account</a>.</p>
<h2>Law</h2>
<p>These terms follow the laws of India.</p>` },

  'child-safety': { title: 'Child safety standards', body: ({ operator, contact }) => `
<p>Fanchat, run by ${operator}, has zero tolerance for child sexual abuse and exploitation (CSAE).</p>
<h2>What is banned</h2>
<ul>
<li>Any child sexual abuse material (CSAM), including drawn or computer-made images.</li>
<li>Grooming, sexual messages to or about a child, sextortion and trafficking.</li>
<li>Any use of Fanchat by people under 18.</li>
</ul>
<h2>How to report it</h2>
<p>In the app, tap the flag on a call, on a host's page or beside a fan, and choose "Involves someone under 18". These reports go to the top of our safety team's list. You can also ${contact('contact us')}.</p>
<p>If a child is in danger now, call the police. In India, call 112, or Childline on 1098. You can report online material at <a href="https://cybercrime.gov.in">cybercrime.gov.in</a>.</p>
<h2>What we do</h2>
<ul>
<li>We review these reports first and suspend accounts involved.</li>
<li>We remove abuse material when we learn of it, and report it to the authorities as the law requires.</li>
<li>We keep the records that the law tells us to keep.</li>
</ul>
<h2>Contact for child safety</h2>
<p>For questions about these standards, ${contact('contact our child safety lead')}.</p>` },

  'delete-account': { title: 'Delete your Fanchat account', body: ({ contact }) => `
<p>You can do this in the app under <b>Your account</b>, or here without the app.</p>
<h2>What is erased</h2>
<p>Your name, username, password, profile and picture, your places in line, your questions, your alerts, and every photo from your calls. The other person loses the shared photo in Fanchat too, but copies they've already saved stay with them. Hosts also lose their line.</p>
<h2>What is kept</h2>
<p>Reports about an account are kept for up to one year after we close them, for safety. Backups held by our hosting company may hold deleted data for a short time.</p>
<p><b>This happens at once and can't be undone.</b></p>
<form id="f"><label>Username<input name="handle" autocomplete="username" autocapitalize="none" required></label><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button>Delete my account</button><p id="m" role="status"></p></form>
<p>Forgotten your password? ${contact('Contact us')} with your username, and we'll check that it's you and delete the account.</p>
<script>
const f = document.getElementById('f'), m = document.getElementById('m');
f.onsubmit = async (e) => {
  e.preventDefault(); const b = f.querySelector('button'); b.disabled = true; m.textContent = 'Deleting…';
  try {
    const r = await fetch('/api/delete-account', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(f))) });
    if (r.ok) { f.textContent = 'Your account and its data have been deleted.'; try { localStorage.removeItem('fanchat.token'); } catch {} return; }
    m.textContent = (await r.json()).error;
  } catch { m.textContent = "Can't reach Fanchat. Check your connection and try again."; }
  b.disabled = false;
};
</script>` },
};

export function page(name, { operator, email }) {
  const { title, body } = PAGES[name];
  const contact = (words) => (email ? `<a href="mailto:${esc(email)}">${words}</a> at ${esc(email)}` : `${words} through our app store page`);
  const nav = Object.entries({ privacy: 'Privacy', terms: 'Terms', 'child-safety': 'Child safety', 'delete-account': 'Delete account' }).map(([k, v]) => `<a href="/${k}"${k === name ? ' aria-current="page"' : ''}>${v}</a>`).join('');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title} | Fanchat</title><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="/icon.svg">
<style>*{box-sizing:border-box}body{margin:0;background:#fbf7fa;color:#2b0f26;font:17px/1.6 system-ui,sans-serif}header{background:#2b0f26;color:#fff}.w{width:min(720px,100% - 40px);margin:auto}header .w{display:flex;flex-wrap:wrap;gap:8px 20px;align-items:center;padding:16px 0}header a{color:#fff;text-decoration:none;padding:6px 0}header a:first-child{font-weight:800;font-size:1.35rem;margin-inline-end:auto}[aria-current]{text-decoration:underline!important;text-underline-offset:6px}main{padding:36px 0 80px}h1{font-size:2.25rem;line-height:1.1;margin:0 0 6px}h2{font-size:1.25rem;margin:32px 0 8px}p{margin:0 0 14px}li{margin-bottom:8px}ul{padding-inline-start:22px;margin:0}a{color:#b00d44}.d{color:#6a5065;margin-bottom:24px}form{display:grid;gap:14px;background:#fff;border:1px solid #e8dce5;border-radius:16px;padding:20px;margin:24px 0;max-width:420px}label{display:grid;gap:4px;font-weight:600}input{font:inherit;height:46px;padding:0 12px;border:1px solid #9b8296;border-radius:10px}button{font:inherit;font-weight:600;height:50px;border:0;border-radius:10px;background:#c8104e;color:#fff;cursor:pointer}button:disabled{opacity:.6}:focus-visible{outline:3px solid #c8104e;outline-offset:2px}form p{margin:0}</style></head>
<body><header><div class="w"><a href="/">Fanchat</a>${nav}</div></header><main class="w"><h1>${title}</h1>${name === 'delete-account' ? '' : `<p class="d">Last updated ${updated}</p>`}${body({ operator: esc(operator), contact })}</main></body></html>`;
}
