# -*- coding: utf-8 -*-
"""
Quiz Funnel Runner v4.1
DOM Analysis + AI (any OpenAI-compatible API) + Playwright
"""

import sys, io, os, json, time, random, re, base64, hashlib, shutil, traceback

if sys.platform == 'win32':
    sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

import requests
from playwright.sync_api import sync_playwright

# ─────────────────────────────────────────────
# CONFIG
# ─────────────────────────────────────────────
API_URL   = os.environ.get("API_URL", "https://polza.ai/api/v1/chat/completions")
API_KEY   = os.environ.get("API_KEY", os.environ.get("POLZA_API_KEY", ""))
API_MODEL = os.environ.get("API_MODEL", "deepseek/deepseek-chat-v3-0324")
MAX_STEPS    = 120
IPHONE_W, IPHONE_H = 390, 844
UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 16_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.6 Mobile/15E148 Safari/604.1"

FUNNELS = [
    "https://quiz.fitme.expert/intro-111",
    "https://madmuscles.com/funnel/default-uni-soft-new/step-one",
    "https://dance-bit.com/welcomeBellyRef",
]

PERSONA = {
    "name":         "John",
    "age":          28,
    "height":       175,
    "weight":       75,
    "goal_weight":  68,
    "email":        "john.testuser2024@gmail.com",
    "goal":         "lose weight and get fit",
    "gender":       "male",
    "activity":     "moderately active",
    "birth_date":   "1997-06-15",   # ISO format YYYY-MM-DD
}

RESULTS_DIR = os.path.join(os.path.dirname(__file__), '..', 'results')

# ─────────────────────────────────────────────
# LOGGING
# ─────────────────────────────────────────────
LOG_DIR = os.path.join(os.path.dirname(__file__), '..', 'logs')
LOG_FILE = None

def init_log_file():
    """Create log file in project/logs/ directory"""
    global LOG_FILE
    os.makedirs(LOG_DIR, exist_ok=True)
    timestamp = time.strftime('%Y%m%d_%H%M%S')
    log_path = os.path.join(LOG_DIR, f'run_{timestamp}.log')
    LOG_FILE = open(log_path, 'w', encoding='utf-8')
    return log_path

def log(level, message):
    print(json.dumps({"type": "log", "level": level, "message": str(message)}, ensure_ascii=True), flush=True)
    # Also write to log file
    if LOG_FILE:
        try:
            ts = time.strftime('%H:%M:%S')
            LOG_FILE.write(f"[{ts}][{level}] {message}\n")
            LOG_FILE.flush()
        except: pass

def send_screenshot(path, step, screen_type, funnel_id):
    try:
        if not os.path.exists(path): return
        with open(path, 'rb') as f:
            b64 = base64.b64encode(f.read()).decode('ascii')
        print(json.dumps({
            "type": "screenshot", "step": step, "screen_type": screen_type,
            "funnel_id": funnel_id, "filename": os.path.basename(path), "data": b64
        }, ensure_ascii=True), flush=True)
    except Exception as e:
        log("error", f"[SCREENSHOT] Send error: {e}")

# ─────────────────────────────────────────────
# DEEPSEEK API
# ─────────────────────────────────────────────
def check_api():
    """Check if DeepSeek API key is valid"""
    if not API_KEY:
        return False
    try:
        r = requests.post(API_URL, json={
            "model": API_MODEL,
            "messages": [{"role": "user", "content": "ping"}],
            "max_tokens": 5,
        }, headers={
            "Authorization": f"Bearer {API_KEY}",
            "Content-Type": "application/json",
        }, timeout=10)
        return r.status_code == 200
    except:
        return False

def extract_json(text):
    if not text: return None
    text = re.sub(r'```json\s*', '', text)
    text = re.sub(r'```\s*', '', text).strip()
    try: return json.loads(text)
    except: pass
    depth, start = 0, -1
    for i, c in enumerate(text):
        if c == '{':
            if depth == 0: start = i
            depth += 1
        elif c == '}':
            depth -= 1
            if depth == 0 and start != -1:
                try: return json.loads(text[start:i+1])
                except: pass
    return None

def _default_vision():
    return {
        "type": "other", "confidence": 0.5, "description": "unknown",
        "question_text": "", "is_multiselect": False,
        "answer_options": [], "has_continue_button": True
    }

def call_ai(question_text, options):
    """
    DeepSeek reads the question TEXT and options TEXT and picks the best answer.
    """
    if not options:
        return 0, "", "no options"

    if not API_KEY:
        log("warn", "[AI] No API key — using heuristic choice")
        return _heuristic_choice(question_text, options)

    try:
        opts_text = "\n".join(f"{i}. {o}" for i, o in enumerate(options))

        messages = [
            {"role": "system", "content": "You are a quiz-filling assistant. Respond with ONLY valid JSON, no markdown, no explanation."},
            {"role": "user", "content": f"""You are filling a health/fitness quiz for this person:
Name: {PERSONA['name']} | Age: {PERSONA['age']} | Gender: {PERSONA.get('gender','male')}
Height: {PERSONA['height']} cm | Weight: {PERSONA['weight']} kg | Goal weight: {PERSONA['goal_weight']} kg
Goal: {PERSONA.get('goal','lose weight and get fit')} | Activity: {PERSONA.get('activity','moderately active')}

QUESTION: "{question_text}"

AVAILABLE OPTIONS:
{opts_text}

YOUR TASK:
- Read the question and all options carefully
- Pick the single option that best fits this person's profile
- If the question is about an age range, pick the range that includes {PERSONA['age']}
- If the question is about a weight range, pick the range that includes {PERSONA['weight']} kg
- If the question is about a height range, pick the range that includes {PERSONA['height']} cm
- NEVER pick options that look like headers: "Select all", "Choose areas", "None of the above" (unless it is the only option)
- choice_index must be a number from 0 to {len(options) - 1}

Respond with ONLY this JSON:
{{"choice_index": 0, "choice_text": "the chosen option text", "reason": "one sentence why"}}"""}
        ]

        r = requests.post(API_URL, json={
            "model": API_MODEL,
            "messages": messages,
            "temperature": 0.1,
            "max_tokens": 200,
        }, headers={
            "Authorization": f"Bearer {API_KEY}",
            "Content-Type": "application/json",
        }, timeout=30)

        if r.status_code != 200:
            log("error", f"[AI] API error {r.status_code}: {r.text[:200]}")
            return _heuristic_choice(question_text, options)

        raw = r.json().get('choices', [{}])[0].get('message', {}).get('content', '').strip()
        log("info", f"[AI] Raw: {raw[:300]}")

        parsed = extract_json(raw)
        if not parsed:
            log("warn", "[AI] JSON parse failed, using heuristic")
            return _heuristic_choice(question_text, options)

        idx = int(parsed.get('choice_index', 0))
        idx = max(0, min(idx, len(options) - 1))
        text = options[idx]
        reason = parsed.get('reason', '')

        log("info",  f"[AI] >>> SELECTED: [{text}] idx={idx}")
        log("info",  f"[AI] Reason: {reason[:200]}")
        return idx, text, reason

    except Exception as e:
        log("error", f"[AI] Error: {e}")
        return _heuristic_choice(question_text, options)

def _heuristic_choice(question_text, options):
    """Fallback: pick answer using keyword matching when API is unavailable"""
    q = question_text.lower()
    age = PERSONA['age']
    weight = PERSONA['weight']
    height = PERSONA['height']

    for i, opt in enumerate(options):
        ol = opt.lower()
        # Age range matching
        if any(w in q for w in ['age', 'old', 'born']):
            nums = re.findall(r'\d+', ol)
            if len(nums) >= 2:
                lo, hi = int(nums[0]), int(nums[1])
                if lo <= age <= hi:
                    log("info", f"[HEURISTIC] Age match: [{opt}]")
                    return i, opt, f"age {age} in range {lo}-{hi}"
        # Weight range matching
        if any(w in q for w in ['weight', 'kg', 'lb', 'pound']):
            nums = re.findall(r'\d+', ol)
            if len(nums) >= 2:
                lo, hi = int(nums[0]), int(nums[1])
                if lo <= weight <= hi:
                    log("info", f"[HEURISTIC] Weight match: [{opt}]")
                    return i, opt, f"weight {weight} in range {lo}-{hi}"
        # Height range matching
        if any(w in q for w in ['height', 'tall', 'cm']):
            nums = re.findall(r'\d+', ol)
            if len(nums) >= 2:
                lo, hi = int(nums[0]), int(nums[1])
                if lo <= height <= hi:
                    log("info", f"[HEURISTIC] Height match: [{opt}]")
                    return i, opt, f"height {height} in range {lo}-{hi}"
        # Gender matching
        if any(w in q for w in ['gender', 'sex']):
            gender = PERSONA.get('gender', 'male')
            if gender in ol:
                log("info", f"[HEURISTIC] Gender match: [{opt}]")
                return i, opt, f"gender={gender}"
        # Goal matching
        if any(w in q for w in ['goal', 'want', 'achieve', 'looking for']):
            if any(w in ol for w in ['lose', 'weight', 'fit', 'slim', 'lean']):
                log("info", f"[HEURISTIC] Goal match: [{opt}]")
                return i, opt, "matches weight loss goal"

    # Default: pick first option
    log("info", f"[HEURISTIC] No match, picking first: [{options[0]}]")
    return 0, options[0], "default first option"

# ─────────────────────────────────────────────
# BROWSER HELPERS
# ─────────────────────────────────────────────
def stealth_js(page):
    page.add_init_script("""
        Object.defineProperty(navigator, 'webdriver', {get: () => undefined});
        Object.defineProperty(navigator, 'plugins',   {get: () => [1,2,3,4,5]});
        Object.defineProperty(navigator, 'languages', {get: () => ['en-US','en']});
        window.chrome = {runtime: {}};
        Object.defineProperty(navigator, 'permissions', {
            get: () => ({ query: (p) => Promise.resolve({state:'granted'}) })
        });
    """)

def human_delay(a=0.3, b=0.9):
    time.sleep(random.uniform(a, b))

def close_popups(page):
    """Close cookie banners, GDPR popups, and any overlay blocking the page"""
    # --- Strategy 1: Click known cookie/accept buttons by selector ---
    btn_selectors = [
        '#onetrust-accept-btn-handler',
        '#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll',
        '#cookie-accept', '#accept-cookies', '#acceptCookies',
        '[id*="cookie"] button[class*="accept"]',
        '[id*="cookie"] button[class*="agree"]',
        '[id*="cookie"] button[class*="allow"]',
        '[class*="cookie-banner"] button',
        '[class*="cookie-notice"] button[class*="accept"]',
        '[class*="cookie-consent"] button',
        '[class*="cookie"] button[class*="agree"]',
        '[class*="cookie"] button[class*="allow"]',
        '[class*="gdpr"] button',
        '[class*="consent"] button[class*="accept"]',
        '[class*="consent"] button[class*="agree"]',
        'button[aria-label*="Accept"]',
        'button[aria-label*="accept"]',
        'button[aria-label*="Agree"]',
        'button[aria-label*="Allow"]',
        'button[aria-label*="Close"]',
        '[class*="modal-close"]',
        '[class*="popup-close"]',
        '[class*="overlay-close"]',
        '[class*="banner"] button[class*="close"]',
    ]
    closed = 0
    for sel in btn_selectors:
        try:
            for el in page.query_selector_all(sel):
                if el.is_visible():
                    el.click()
                    closed += 1
                    human_delay(0.2, 0.4)
        except: pass

    # --- Strategy 2: JS fallback — find buttons by text content ---
    try:
        result = page.evaluate("""() => {
            const acceptWords = ['accept', 'agree', 'allow', 'got it', 'i understand',
                                 'dismiss', 'close', 'принять', 'согласен',
                                 'accept all', 'allow all', 'agree all', 'accept cookies',
                                 'allow cookies', 'i accept', 'understood'];
            // Removed 'ok' and 'continue' — too broad, can match quiz elements
            const candidates = Array.from(document.querySelectorAll(
                'button, a[role="button"], [class*="cookie"] a, [class*="consent"] a, [class*="gdpr"] a, [class*="banner"] a'
            ));
            let clicked = 0;
            for (const el of candidates) {
                const text = el.textContent.toLowerCase().trim();
                const rect = el.getBoundingClientRect();
                if (rect.width < 20 || rect.height < 10) continue;
                // Skip links to policy/terms pages (they navigate away!)
                const href = (el.getAttribute('href') || '').toLowerCase();
                if (href.includes('policy') || href.includes('terms') || href.includes('cookie-policy') ||
                    href.includes('privacy') || href.includes('legal')) continue;
                // The button text should be short (real accept buttons are concise)
                if (text.length > 40) continue;
                // Check if element is inside a cookie/consent/gdpr container
                const parent5 = (function(e) { let p=''; for(let i=0;i<5&&e;i++){p+=' '+(e.className||'')+' '+(e.id||'');e=e.parentElement;} return p.toLowerCase(); })(el);
                const inBanner = /cookie|consent|gdpr|privacy|banner|overlay|modal|popup|notice/.test(parent5);
                if (inBanner && acceptWords.some(w => text.includes(w))) {
                    el.click();
                    clicked++;
                    if (clicked >= 3) break;
                }
            }
            return clicked;
        }""")
        if result:
            closed += result
    except: pass

    # --- Strategy 3: Direct text match for cookie buttons (no container check) ---
    # Some cookie banners use generic containers, so match by button text directly
    if closed == 0:
        try:
            result = page.evaluate("""() => {
                const cookieTexts = ['accept all cookies', 'accept cookies', 'accept all',
                                     'allow all cookies', 'allow cookies', 'allow all',
                                     'i agree', 'agree to all', 'agree all',
                                     'принять все', 'принять cookies', 'reject all',
                                     'accept & close', 'got it', 'i understand'];
                const els = Array.from(document.querySelectorAll('button, a, [role="button"]'));
                for (const el of els) {
                    const text = el.textContent.toLowerCase().trim();
                    const rect = el.getBoundingClientRect();
                    if (rect.width < 30 || rect.height < 10 || !el.offsetParent) continue;
                    if (text.length > 30) continue;
                    // Skip links to other pages
                    const href = (el.getAttribute('href') || '').toLowerCase();
                    if (href && href !== '#' && href !== 'javascript:void(0)' && !href.startsWith('#')) {
                        if (href.includes('policy') || href.includes('terms') || href.includes('privacy')) continue;
                    }
                    if (cookieTexts.some(ct => text === ct || text.includes(ct))) {
                        el.click();
                        return text.substring(0, 40);
                    }
                }
                return null;
            }""")
            if result:
                closed += 1
                log("info", f"[POPUP] Direct text match: '{result}'")
        except: pass

    if closed:
        log("info", f"[POPUP] Closed {closed} popup(s) / cookie banner(s)")
    try: page.keyboard.press("Escape")
    except: pass

def accept_consents(page):
    """Accept consent/terms checkboxes AND mandatory checkboxes — never quiz answer checkboxes.
    Handles hidden inputs (opacity:0) that have custom visual overlays on top."""
    consent_words = ['terms', 'privacy', 'agree', 'consent', 'gdpr', '18+', 'policy',
                     'accept', 'legal', 'rules', 'condition', 'required', 'mandatory',
                     'confirm', 'acknowledge', 'subscribe', 'newsletter', 'notification',
                     'cookie', 'data processing', 'personal data', 'by continuing']
    quiz_words    = ['goal', 'weight', 'height', 'exercise', 'activity', 'health', 'area', 'body',
                     'sleep', 'stress', 'diet', 'water', 'workout', 'fitness', 'walk', 'run',
                     'problem', 'improve', 'belly', 'arms', 'legs', 'chest', 'back',
                     'muscle', 'fat', 'cardio', 'flexibility']
    checked = 0
    try:
        for cb in page.query_selector_all('input[type="checkbox"]'):
            try:
                # Check if element or its parent is in the page (handles hidden inputs with custom UI)
                in_page = page.evaluate("""el => {
                    if (el.checked) return false;  // already checked
                    const rect = el.getBoundingClientRect();
                    if (rect.width > 0 && rect.height > 0 && rect.top > -200 && rect.top < 2000) return true;
                    // Hidden input — check if parent container is visible
                    const parent = el.parentElement;
                    if (!parent) return false;
                    const pRect = parent.getBoundingClientRect();
                    if (pRect.width > 0 && pRect.height > 0 && pRect.top > -200 && pRect.top < 2000) return true;
                    const gp = parent.parentElement;
                    if (!gp) return false;
                    const gpRect = gp.getBoundingClientRect();
                    return gpRect.width > 0 && gpRect.height > 0 && gpRect.top > -200 && gpRect.top < 2000;
                }""", cb)
                if not in_page: continue

                ctx = page.evaluate("""el => {
                    const label = el.closest('label') || document.querySelector('label[for="'+el.id+'"]');
                    const parent = el.parentElement;
                    const grandparent = parent ? parent.parentElement : null;
                    const greatgp = grandparent ? grandparent.parentElement : null;
                    const parts = [];
                    if (label) parts.push(label.textContent);
                    if (parent) parts.push(parent.textContent);
                    if (grandparent) parts.push(grandparent.textContent);
                    if (greatgp) parts.push(greatgp.textContent);
                    const required = el.required || el.getAttribute('aria-required') === 'true';
                    return {text: parts.join(' ').toLowerCase().substring(0, 400), required: required};
                }""", cb)

                text = ctx.get('text', '') if isinstance(ctx, dict) else str(ctx)
                is_required = ctx.get('required', False) if isinstance(ctx, dict) else False
                has_consent = any(w in text for w in consent_words)
                has_quiz    = any(w in text for w in quiz_words)

                # Accept if: consent-related OR required (but NOT quiz-related)
                if (has_consent or is_required) and not has_quiz:
                    # Try click — works for both visible and some hidden inputs
                    cb.click()
                    # Verify it's checked; if hidden input didn't toggle, force it
                    is_now_checked = page.evaluate("el => el.checked", cb)
                    if not is_now_checked:
                        page.evaluate("""el => {
                            el.checked = true;
                            el.dispatchEvent(new Event('change', {bubbles: true}));
                            el.dispatchEvent(new Event('input', {bubbles: true}));
                            // Also try clicking parent wrapper (custom checkbox UI)
                            const wrapper = el.closest('[class*="check"], [class*="consent"], [class*="agree"]');
                            if (wrapper) wrapper.click();
                        }""", cb)
                    checked += 1
                    log("info", f"[CONSENT] Checked: '{text[:60].strip()}'{'(required)' if is_required else ''}")
                    human_delay(0.2, 0.3)
            except: pass
    except: pass
    if checked:
        log("info", f"[CONSENT] Accepted {checked} checkbox(es)")

def force_check_all_consents(page):
    """Force-check ALL unchecked checkboxes — more aggressive than accept_consents.
    Works with hidden inputs (opacity:0), custom checkbox components, and React/Vue controlled inputs."""
    checked = 0
    try:
        checked = page.evaluate("""() => {
            let count = 0;
            const done = new Set();
            // Standard checkboxes (including hidden ones used with custom UI overlays)
            const checkboxes = document.querySelectorAll('input[type="checkbox"]');
            for (const cb of checkboxes) {
                if (cb.checked) continue;
                const rect = cb.getBoundingClientRect();
                // Allow hidden checkboxes if parent is visible (custom checkbox UI)
                if (rect.width === 0 && rect.height === 0) {
                    const p = cb.parentElement;
                    if (!p) continue;
                    const pr = p.getBoundingClientRect();
                    if (pr.width === 0 && pr.height === 0) continue;
                }
                // Use click() only — it properly toggles unchecked → checked
                // DO NOT set cb.checked=true before click — that causes double-toggle!
                cb.click();
                // Verify it's now checked; if framework reverted it, force manually
                if (!cb.checked) {
                    cb.checked = true;
                    cb.dispatchEvent(new Event('change', {bubbles: true}));
                    cb.dispatchEvent(new Event('input', {bubbles: true}));
                }
                done.add(cb);
                count++;
            }
            // Custom checkbox components (div/span with role=checkbox)
            const customs = document.querySelectorAll('[role="checkbox"]:not([aria-checked="true"])');
            for (const el of customs) {
                el.click();
                count++;
            }
            // Clickable labels containing unchecked checkboxes (skip already handled)
            const labels = document.querySelectorAll('label');
            for (const lbl of labels) {
                const cb = lbl.querySelector('input[type="checkbox"]');
                if (cb && !cb.checked && !done.has(cb)) {
                    lbl.click();
                    if (!cb.checked) {
                        cb.checked = true;
                        cb.dispatchEvent(new Event('change', {bubbles: true}));
                    }
                    count++;
                }
            }
            // Also try clicking parent/sibling elements that look like custom checkboxes
            // (some sites use div.checkbox-wrapper > input[hidden] + span.checkbox-visual)
            for (const cb of checkboxes) {
                if (cb.checked) continue;
                const wrapper = cb.closest('[class*="check"], [class*="consent"], [class*="agree"], [class*="accept"]');
                if (wrapper && !done.has(cb)) {
                    wrapper.click();
                    if (!cb.checked) {
                        cb.checked = true;
                        cb.dispatchEvent(new Event('change', {bubbles: true}));
                    }
                    count++;
                }
            }
            return count;
        }""")
    except: pass
    if checked:
        log("info", f"[RECOVERY] Force-checked {checked} checkbox(es)")
    return checked

def force_click_any(page, exclude_texts=None):
    """Click the most prominent interactive element on the page — last resort when stuck.
    Uses Playwright mouse.click for reliable event dispatch. Deprioritizes help/support elements."""
    if exclude_texts is None:
        exclude_texts = []
    try:
        exclude_lower = [t.lower().strip() for t in exclude_texts]
        coords = page.evaluate("""(excludeTexts) => {
            // Collect ALL potentially clickable elements (very broad)
            const candidates = Array.from(document.querySelectorAll(
                'button, a, [role="button"], [role="link"], [onclick], [tabindex], ' +
                'div[class*="btn"], div[class*="card"], div[class*="option"], ' +
                'div[class*="item"], div[class*="block"], div[class*="select"], ' +
                'div[class*="choice"], div[class*="answer"], div[class*="age"], ' +
                'div[class*="quiz"], div[class*="step"], div[class*="variant"], ' +
                'li[class], span[class*="btn"], span[class*="option"]'
            ));
            const skip = ['nav','header','footer','menu','logo','cookie','consent','settings','toolbar','sidebar'];
            const skipText = ['terms of use', 'privacy policy', 'cookie policy', 'cookie notice',
                              'cookie settings', 'log in', 'sign in', 'sign up', 'change language',
                              'language', 'settings', 'preferences', 'account', 'profile',
                              'help', 'need help', 'support', 'contact us', 'faq'];
            const deprioritize = ['help', 'need help', 'support', 'contact', 'faq', 'chat',
                                  'language', 'lang', 'locale', 'translate'];
            const scored = [];
            for (const el of candidates) {
                const rect = el.getBoundingClientRect();
                if (rect.width < 40 || rect.height < 20) continue;
                if (rect.top < 30 || rect.top > 900) continue;
                const style = window.getComputedStyle(el);
                if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
                const tag = el.tagName.toLowerCase();
                const cl = (el.className || '').toLowerCase();
                const id = (el.id || '').toLowerCase();
                const text = el.textContent.trim().toLowerCase();
                if (skip.some(s => cl.includes(s) || id.includes(s))) continue;
                if (skipText.some(s => text === s)) continue;
                // Skip previously attempted elements
                if (excludeTexts.some(e => text === e || text.includes(e))) continue;
                const href = (el.getAttribute('href') || '').toLowerCase();
                if (href.includes('terms') || href.includes('privacy') || href.includes('policy') ||
                    href.includes('login') || href.includes('sign') || href.includes('settings') ||
                    href.includes('language') || href.includes('locale') || href.includes('account') ||
                    href.includes('profile') || href.includes('preferences')) continue;
                // Skip help-related LINKS (but not buttons with "help" in content)
                if (href.includes('help') || href.includes('support') || href.includes('faq')) continue;
                if (text.length < 1 || text.length > 80) continue;
                // Score: bigger, more centered, cursor pointer = better
                let score = rect.width * rect.height;
                if (style.cursor === 'pointer') score *= 2;
                if (tag === 'button') score *= 2.0;
                if (tag === 'a') score *= 1.5;
                // Prefer elements in the content area
                if (rect.top > 100 && rect.top < 700) score *= 1.5;
                // Boost elements with short text (likely quiz options)
                if (text.length > 3 && text.length < 30) score *= 1.5;
                // STRONGLY deprioritize help/support elements
                if (deprioritize.some(d => text.includes(d) || cl.includes(d))) score *= 0.05;
                // Boost elements that look like quiz options (age, numbers, etc.)
                if (/age|\\d+-\\d+|\\d+\\+/.test(text)) score *= 3;
                scored.push({text, score, x: rect.x + rect.width/2, y: rect.y + rect.height/2});
            }
            if (scored.length === 0) return null;
            scored.sort((a, b) => b.score - a.score);
            const best = scored[0];
            return {x: best.x, y: best.y, text: best.text.substring(0, 60)};
        }""", exclude_lower)
        if coords:
            page.mouse.click(coords['x'], coords['y'])
            human_delay(0.2, 0.4)
            log("info", f"[RECOVERY] Force-clicked: '{coords['text']}'")
            return True
    except: pass
    return False

def recover_from_stuck(page, consec_url):
    """Try various recovery strategies when stuck on a page.
    Checks both URL change and content/fingerprint change (for SPAs)."""
    log("warn", f"[RECOVERY] Stuck {consec_url}x — trying recovery actions...")
    old_url = page.url
    old_fp = get_fingerprint(page)
    clicked_texts = []  # Track what we clicked to avoid re-clicking

    def check_changed():
        """Check if page changed via URL or content fingerprint (SPA detection)"""
        if page.url != old_url:
            return True
        new_fp = get_fingerprint(page)
        if new_fp != old_fp:
            return True
        return False

    # Strategy 1: Aggressive popup close
    close_popups(page)
    human_delay(0.5, 0.8)
    if check_changed():
        log("info", "[RECOVERY] Popup close triggered navigation!")
        return True

    # Strategy 2: Force-check all consent checkboxes THEN click card
    num_checked = force_check_all_consents(page)
    human_delay(0.5, 0.8)
    if num_checked:
        # After checking consent, try clicking the best content element
        force_click_any(page, exclude_texts=clicked_texts)
        human_delay(1.5, 2.0)
        if check_changed():
            log("info", "[RECOVERY] Checkbox + force-click triggered navigation!")
            return True

    # Strategy 3: Try clicking the most prominent button/card
    force_click_any(page, exclude_texts=clicked_texts)
    human_delay(1.5, 2.0)
    if check_changed():
        log("info", "[RECOVERY] Force-click triggered navigation!")
        return True

    # Strategy 4: Scroll down and try again with different element
    try:
        page.evaluate("window.scrollBy(0, 300)")
        human_delay(0.5, 0.8)
        force_click_any(page, exclude_texts=clicked_texts)
        human_delay(1.5, 2.0)
        if check_changed():
            log("info", "[RECOVERY] Scroll + force-click worked!")
            return True
    except: pass

    # Strategy 5: Press Escape (close modal/overlay) and try clicking
    try:
        page.keyboard.press("Escape")
        human_delay(0.5, 1.0)
        force_click_any(page, exclude_texts=clicked_texts)
        human_delay(1.5, 2.0)
        if check_changed():
            log("info", "[RECOVERY] Escape + force-click worked!")
            return True
    except: pass

    log("warn", "[RECOVERY] All recovery strategies failed")
    return False

def get_fingerprint(page):
    try:
        url  = page.url
        text = page.evaluate("() => document.body ? document.body.innerText.substring(0,400) : ''")
        cnt  = page.evaluate("() => document.querySelectorAll('input,button,[role=radio],[role=checkbox],label').length")
        return hashlib.md5(f"{url}|{text}|{cnt}".encode()).hexdigest()[:10]
    except:
        return "err"

def wait_for_url_change(page, old_url, timeout=7):
    deadline = time.time() + timeout
    while time.time() < deadline:
        time.sleep(0.3)
        if page.url != old_url:
            return True
    return False

def wait_for_content_change(page, old_fp, timeout=5):
    deadline = time.time() + timeout
    while time.time() < deadline:
        time.sleep(0.3)
        if get_fingerprint(page) != old_fp:
            return True
    return False

def is_visible(el):
    try: return el.is_visible()
    except: return False

def get_visible(page, selector):
    try:
        return [e for e in page.query_selector_all(selector) if is_visible(e)]
    except:
        return []

# ─────────────────────────────────────────────
# INPUT FILLING
# ─────────────────────────────────────────────
def get_field_value(el, page):
    """Determine what value to type into a field based on its context.
    Two-phase approach: (1) direct field attributes, (2) broader page context.
    This makes detection robust across different sites and layouts."""
    try:
        info = page.evaluate("""el => {
            // Phase 1: Direct field attributes (high confidence)
            const direct = [];
            if (el.placeholder) direct.push(el.placeholder);
            if (el.name)        direct.push(el.name);
            if (el.id)          direct.push(el.id);
            if (el.type)        direct.push(el.type);
            if (el.getAttribute('aria-label')) direct.push(el.getAttribute('aria-label'));
            // Direct label
            const labelEl = el.closest('label') || (el.id ? document.querySelector('label[for="'+el.id+'"]') : null);
            if (labelEl) direct.push(labelEl.textContent.trim());

            // Phase 2: Question heading (medium confidence)
            // Look for the nearest heading or question text above the input
            let question = '';
            const headings = document.querySelectorAll('h1, h2, h3, [class*="question"], [class*="title"]');
            for (const h of headings) {
                const rect = h.getBoundingClientRect();
                if (rect.width < 50 || rect.height < 10 || rect.top > 400) continue;
                const tag = h.tagName.toLowerCase();
                if (tag === 'button' || tag === 'a') continue;
                const t = h.textContent.trim();
                if (t.length > 5 && t.length < 200) { question = t; break; }
            }

            // Phase 3: Broader context (low confidence, noisy)
            const broad = [];
            let p = el.parentElement;
            for (let i=0; i<4 && p; i++) {
                broad.push(p.textContent.substring(0, 80));
                p = p.parentElement;
            }

            return {
                direct: direct.join(' ').toLowerCase(),
                question: question.toLowerCase(),
                broad: broad.join(' ').toLowerCase()
            };
        }""", el)
    except:
        info = {'direct': '', 'question': '', 'broad': ''}

    direct = info.get('direct', '')
    question = info.get('question', '')
    broad = info.get('broad', '')
    ctx = f"{direct} {question} {broad}"

    log("info", f"[FORM] Field direct='{direct[:80]}' question='{question[:80]}'")

    # Field rules: each checks (direct, question, broad) with decreasing confidence
    # The rules are ordered so that more specific matches come first

    # EMAIL — very specific, check everywhere
    if any(w in direct for w in ['email', 'e-mail', '@']):
        return PERSONA['email']
    if any(w in question for w in ['email', 'e-mail']):
        return PERSONA['email']

    # PHONE — specific type
    if any(w in direct for w in ['phone', 'tel', 'mobile']):
        return '5551234567'

    # NAME — check direct attributes first (placeholder="Name", name="name", etc.)
    if any(w in direct for w in ['name', 'first name', 'first_name', 'firstname', 'your name',
                                  'full name', 'fullname', 'имя']):
        return PERSONA['name']
    if any(w in question for w in ['your name', "what's your name", 'enter your name',
                                    'first name', 'how should we call', 'call you', 'имя']):
        return PERSONA['name']

    # GOAL WEIGHT — must check before general weight (more specific)
    if any(w in question for w in ['goal weight', 'target weight', 'desired weight',
                                    'want to weigh', 'dream weight', 'ideal weight']):
        return str(PERSONA['goal_weight'])
    if any(w in direct for w in ['goal', 'target', 'desired']):
        if any(w in ctx for w in ['weight', 'kg', 'lb']):
            return str(PERSONA['goal_weight'])

    # HEIGHT — check question first, then direct attrs
    if any(w in question for w in ['height', 'how tall', 'your height']):
        return str(PERSONA['height'])
    if any(w in direct for w in ['height', 'tall']):
        return str(PERSONA['height'])

    # WEIGHT — check question first, then direct attrs
    if any(w in question for w in ['weight', 'how much do you weigh', 'your weight',
                                    'current weight']):
        return str(PERSONA['weight'])
    if any(w in direct for w in ['weight', 'kg', 'lb']):
        return str(PERSONA['weight'])

    # BIRTH DATE — check before AGE (so 'born'/'birth' goes to date, not age)
    if any(w in question for w in ['birth', 'birthday', 'date of birth', 'dob', 'born on',
                                    'when were you born']):
        return PERSONA['birth_date']
    if any(w in direct for w in ['birth', 'birthday', 'dob']):
        return PERSONA['birth_date']

    # AGE — check question first, then direct attrs
    if any(w in question for w in ['age', 'how old', 'years old', 'your age', 'born']):
        return str(PERSONA['age'])
    if any(w in direct for w in ['age', 'born', 'year']):
        return str(PERSONA['age'])

    # BROAD CONTEXT FALLBACK — only if nothing matched above
    # These are less reliable because parent elements contain noise
    if any(w in broad for w in ['email', 'e-mail']):
        return PERSONA['email']
    if any(w in broad for w in ['name', 'your name']):
        # Only match if no numeric indicators in direct attrs
        if not any(w in direct for w in ['number', 'cm', 'kg', 'lb', 'ft']):
            return PERSONA['name']
    if any(w in broad for w in ['goal weight', 'target weight', 'desired weight']):
        return str(PERSONA['goal_weight'])
    if any(w in broad for w in ['height', 'how tall']):
        return str(PERSONA['height'])
    if any(w in broad for w in ['weight', 'how much']):
        return str(PERSONA['weight'])
    if any(w in broad for w in ['age', 'how old']):
        return str(PERSONA['age'])
    if any(w in broad for w in ['phone', 'tel', 'mobile']):
        return '5551234567'

    # Fallback by input type attribute
    try:
        t = page.evaluate("el => el.type", el)
        if t == 'email':  return PERSONA['email']
        if t == 'number': return str(PERSONA['weight'])
        if t == 'tel':    return '5551234567'
    except: pass

    # Last resort
    return str(PERSONA['age'])

def fill_input(el, value, page):
    """Type a value into an input field like a human"""
    try:
        if not is_visible(el): return False
        el.scroll_into_view_if_needed()
        human_delay(0.2, 0.5)

        # Detect masked date input (text input expecting DD/MM/YYYY or similar)
        placeholder = ''
        input_type = ''
        field_context = ''
        try:
            field_info = page.evaluate("""el => {
                const ph = (el.placeholder || '').toLowerCase();
                const name = (el.name || '').toLowerCase();
                const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();
                const id = (el.id || '').toLowerCase();
                const tp = (el.type || '').toLowerCase();
                // Also check parent text for date patterns
                let parentText = '';
                let p = el.parentElement;
                for (let i = 0; i < 3 && p; i++) { parentText += ' ' + (p.textContent || ''); p = p.parentElement; }
                parentText = parentText.toLowerCase().substring(0, 200);
                return {placeholder: ph, type: tp, name, ariaLabel, id, parentText};
            }""", el)
            placeholder = field_info.get('placeholder', '')
            input_type = field_info.get('type', '')
            field_name = field_info.get('name', '')
            field_aria = field_info.get('ariaLabel', '')
            field_id = field_info.get('id', '')
            field_context = field_info.get('parentText', '')
        except: pass

        # Check all field attributes for date mask pattern
        all_field_text = f"{placeholder} {field_name} {field_aria} {field_id} {field_context}"
        has_date_pattern = any(p in all_field_text for p in ['dd', 'mm', 'yyyy', 'дд', 'мм', 'гггг',
                                                              'date of birth', 'dateofbirth', 'dob',
                                                              'birth_date', 'birthdate'])
        is_date_mask = (input_type == 'text' and has_date_pattern)

        if is_date_mask and re.match(r'^\d{4}-\d{2}-\d{2}$', str(value)):
            # Input has a date mask — type only digits in the mask's order
            parts = str(value).split('-')  # ['1997', '06', '15']
            year, month, day = parts[0], parts[1], parts[2]
            # Determine order from placeholder or field context
            mask_source = placeholder if ('dd' in placeholder or 'mm' in placeholder) else all_field_text
            if 'yyyy' in mask_source or 'гггг' in mask_source:
                idx_y = mask_source.find('yyyy') if 'yyyy' in mask_source else mask_source.find('гггг')
                idx_m = mask_source.find('mm') if 'mm' in mask_source else mask_source.find('мм')
                idx_d = mask_source.find('dd') if 'dd' in mask_source else mask_source.find('дд')
                if idx_d >= 0 and idx_m >= 0 and idx_y >= 0:
                    order = sorted([(idx_d, day), (idx_m, month), (idx_y, year)])
                else:
                    order = [(0, day), (1, month), (2, year)]  # default DD/MM/YYYY
            else:
                order = [(0, day), (1, month), (2, year)]  # default DD/MM/YYYY

            digits = ''.join(p[1] for p in order)
            log("info", f"[FORM] Date mask detected ('{placeholder}' / '{field_name}') — typing digits: {digits}")
            el.click(click_count=3)
            human_delay(0.05, 0.1)
            el.press("Control+a")
            human_delay(0.05, 0.1)
            for ch in digits:
                el.type(ch)
                time.sleep(random.uniform(0.05, 0.12))
            human_delay(0.3, 0.5)
            # Press Tab to confirm the mask
            el.press("Tab")
            log("info", f"[FORM] >>> FILLED (date mask): '{digits}'")
            return True

        # Select all existing text and replace
        el.click(click_count=3)
        human_delay(0.05, 0.1)
        el.press("Control+a")
        human_delay(0.05, 0.1)
        el.fill("")
        human_delay(0.1, 0.2)
        # Type character by character
        for ch in str(value):
            el.type(ch)
            time.sleep(random.uniform(0.05, 0.12))
        log("info", f"[FORM] >>> FILLED: '{value}'")
        return True
    except Exception as e:
        log("error", f"[FORM] Fill error: {e}")
        return False

def handle_select(el, page):
    """Pick the best option in a <select> dropdown"""
    try:
        if not is_visible(el): return False
        ctx = page.evaluate("""el => {
            const parts = [];
            if (el.id) {
                const lbl = document.querySelector('label[for="'+el.id+'"]');
                if (lbl) parts.push(lbl.textContent);
            }
            if (el.name) parts.push(el.name);
            let p = el.parentElement;
            for (let i=0; i<4 && p; i++) {
                parts.push(p.textContent.substring(0, 80));
                p = p.parentElement;
            }
            return parts.join(' ').toLowerCase();
        }""", el)

        options = page.evaluate("""el => {
            return Array.from(el.options).map((o, i) => ({idx: i, val: o.value, text: o.textContent.trim()}));
        }""", el)

        if not options or len(options) <= 1:
            return False

        # Pick best option based on context
        target = None

        # Birth date selects (day/month/year dropdowns)
        if any(w in ctx for w in ['birth', 'birthday', 'dob', 'date of birth']):
            bd = PERSONA['birth_date']  # "1997-06-15"
            parts = bd.split('-')  # ['1997', '06', '15']
            if any(w in ctx for w in ['day', 'dd', 'день']):
                target = str(int(parts[2]))  # 15
            elif any(w in ctx for w in ['month', 'mm', 'месяц']):
                target = str(int(parts[1]))  # 6
            elif any(w in ctx for w in ['year', 'yyyy', 'год']):
                target = parts[0]  # 1997
            else:
                target = parts[0]  # default to year
        elif any(w in ctx for w in ['height', 'cm', 'tall']):
            target = str(PERSONA['height'])
        elif any(w in ctx for w in ['weight', 'kg', 'lb']):
            target = str(PERSONA['weight'])
        elif any(w in ctx for w in ['age', 'year', 'born']):
            target = str(PERSONA['age'])

        if target:
            # Find closest numeric match
            best_idx = 1  # skip first (placeholder)
            best_diff = 9999
            for opt in options[1:]:  # skip first empty/placeholder
                try:
                    nums = re.findall(r'\d+', opt['text'])
                    for n in nums:
                        diff = abs(int(n) - int(target))
                        if diff < best_diff:
                            best_diff = diff
                            best_idx = opt['idx']
                except: pass
            el.select_option(index=best_idx)
            log("info", f"[FORM] >>> SELECT: chose idx={best_idx} for '{ctx[:60]}'")
            return True
        else:
            # Pick second option (first is usually placeholder)
            idx = min(1, len(options) - 1)
            el.select_option(index=idx)
            log("info", f"[FORM] >>> SELECT: chose idx={idx} (default)")
            return True
    except Exception as e:
        log("error", f"[FORM] Select error: {e}")
        return False


def handle_inputs(page):
    """Find and fill all visible input fields, selects, and textareas. Returns count filled."""
    filled = 0
    selectors = [
        'input[type="email"]',
        'input[type="number"]',
        'input[type="text"]',
        'input[type="tel"]',
        'input[type="password"]',
        'input:not([type])',
    ]
    already_filled = set()
    for sel in selectors:
        for el in get_visible(page, sel):
            try:
                box = el.bounding_box()
                if not box or box['width'] < 20 or box['height'] < 10:
                    continue
                # Skip already-filled fields
                current_val = page.evaluate("el => el.value", el) or ''
                if current_val.strip():
                    continue
                val = get_field_value(el, page)
                if fill_input(el, val, page):
                    filled += 1
                    human_delay(0.3, 0.6)
            except: pass

    # Handle <select> dropdowns
    for el in get_visible(page, 'select'):
        try:
            box = el.bounding_box()
            if not box or box['width'] < 20 or box['height'] < 10:
                continue
            if handle_select(el, page):
                filled += 1
                human_delay(0.3, 0.5)
        except: pass

    # Handle <textarea>
    for el in get_visible(page, 'textarea'):
        try:
            box = el.bounding_box()
            if not box or box['width'] < 20 or box['height'] < 10:
                continue
            current_val = page.evaluate("el => el.value", el) or ''
            if current_val.strip():
                continue
            if fill_input(el, PERSONA.get('goal', 'lose weight and get fit'), page):
                filled += 1
                human_delay(0.3, 0.5)
        except: pass

    # Handle custom input components (contenteditable, [role=spinbutton], etc.)
    custom_sels = [
        '[contenteditable="true"]',
        '[role="spinbutton"]',
        '[role="textbox"]',
    ]
    for sel in custom_sels:
        for el in get_visible(page, sel):
            try:
                box = el.bounding_box()
                if not box or box['width'] < 20 or box['height'] < 10:
                    continue
                current = page.evaluate("el => el.textContent || el.innerText || ''", el)
                if current.strip():
                    continue
                val = get_field_value(el, page)
                el.click()
                human_delay(0.1, 0.2)
                page.keyboard.type(str(val), delay=80)
                filled += 1
                log("info", f"[FORM] >>> FILLED custom: '{val}'")
                human_delay(0.3, 0.5)
            except: pass

    # Handle range/slider inputs
    for el in get_visible(page, 'input[type="range"]'):
        try:
            box = el.bounding_box()
            if not box or box['width'] < 30: continue
            ctx = page.evaluate("""el => {
                let p = el.parentElement;
                let text = '';
                for (let i=0; i<4 && p; i++) { text += ' ' + p.textContent; p=p.parentElement; }
                return text.toLowerCase().substring(0, 200);
            }""", el)
            target = str(PERSONA['weight'])
            if any(w in ctx for w in ['height', 'cm', 'tall']): target = str(PERSONA['height'])
            elif any(w in ctx for w in ['age', 'old']): target = str(PERSONA['age'])
            page.evaluate(f"""el => {{
                el.value = {target};
                el.dispatchEvent(new Event('input', {{bubbles: true}}));
                el.dispatchEvent(new Event('change', {{bubbles: true}}));
            }}""", el)
            filled += 1
            log("info", f"[FORM] >>> SLIDER: set to {target}")
        except: pass

    # Handle date inputs
    for el in get_visible(page, 'input[type="date"]'):
        try:
            box = el.bounding_box()
            if not box or box['width'] < 30: continue
            current_val = page.evaluate("el => el.value", el) or ''
            if current_val.strip(): continue
            bd = PERSONA['birth_date']  # "1997-06-15"
            page.evaluate(f"""el => {{
                const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
                    window.HTMLInputElement.prototype, 'value').set;
                nativeInputValueSetter.call(el, '{bd}');
                el.dispatchEvent(new Event('input', {{bubbles: true}}));
                el.dispatchEvent(new Event('change', {{bubbles: true}}));
            }}""", el)
            filled += 1
            log("info", f"[FORM] >>> DATE: set to {bd}")
        except: pass

    # Handle counter/stepper elements (e.g. water glasses)
    # Only run if question context suggests a counter, not on every input page
    try:
        page_text = page.evaluate("() => document.body ? document.body.innerText.substring(0, 1500).toLowerCase() : ''") or ''
        counter_keywords = ['water', 'glass', 'cup', 'drink', 'how much', 'how many',
                           'quantity', 'count', 'стакан', 'воды', 'сколько', 'количество']
        if any(kw in page_text for kw in counter_keywords):
            filled += handle_counters(page)
    except:
        pass

    if filled:
        log("info", f"[FORM] Filled {filled} field(s)")
    return filled


def handle_counters(page):
    """Handle counter/stepper UI elements (e.g. water glass count, quantity selectors).
    Pattern 1: Grid of clickable items with SVG icons (water glasses on dance-bit etc.)
    Pattern 2: Explicit "+" text buttons
    Pattern 3: Numbered clickable items (1, 2, 3... 10)
    Returns count of interactions."""
    count = 0

    # Pattern 1: Find clickable items that contain SVGs and are arranged in a grid
    # This catches water glass icons, cup icons, etc.
    try:
        grid_items = page.evaluate("""() => {
            // Strategy: find all SVG elements, then get their clickable parent containers
            const svgs = document.querySelectorAll('svg');
            const containers = [];
            const seen = new Set();

            for (const svg of svgs) {
                // Walk up to find the clickable container
                let el = svg.parentElement;
                for (let i = 0; i < 4 && el; i++) {
                    const style = window.getComputedStyle(el);
                    const rect = el.getBoundingClientRect();
                    // Skip tiny, huge, or off-screen elements
                    if (rect.width < 25 || rect.height < 25 || rect.width > 150 || rect.height > 150) {
                        el = el.parentElement;
                        continue;
                    }
                    if (rect.top < 0 || rect.top > window.innerHeight) {
                        el = el.parentElement;
                        continue;
                    }
                    // Must be clickable
                    if (style.cursor === 'pointer' || el.tagName === 'BUTTON' ||
                        el.getAttribute('role') === 'button' || el.onclick ||
                        el.getAttribute('tabindex')) {
                        const key = Math.round(rect.x) + ',' + Math.round(rect.y);
                        if (!seen.has(key)) {
                            seen.add(key);
                            containers.push({
                                x: rect.x + rect.width/2,
                                y: rect.y + rect.height/2,
                                w: rect.width,
                                h: rect.height
                            });
                        }
                        break;
                    }
                    el = el.parentElement;
                }
            }

            // Filter: only return if we have 3+ similar-sized items (grid pattern)
            if (containers.length < 3) return [];
            // Check that items are roughly the same size (grid pattern)
            const avgW = containers.reduce((s, c) => s + c.w, 0) / containers.length;
            const avgH = containers.reduce((s, c) => s + c.h, 0) / containers.length;
            const uniform = containers.filter(c =>
                Math.abs(c.w - avgW) < avgW * 0.5 && Math.abs(c.h - avgH) < avgH * 0.5
            );
            return uniform.length >= 3 ? uniform : [];
        }""")

        if grid_items and len(grid_items) >= 3:
            to_click = random.randint(min(5, len(grid_items)), min(8, len(grid_items)))
            for i in range(to_click):
                item = grid_items[i]
                page.mouse.click(item['x'], item['y'])
                human_delay(0.3, 0.6)
            count += 1
            log("info", f"[FORM] >>> COUNTER: clicked {to_click} of {len(grid_items)} grid items (SVG)")
    except Exception as e:
        log("warn", f"[FORM] Counter pattern 1 error: {e}")

    # Pattern 2: Explicit "+" text buttons
    if count == 0:
        try:
            plus_btns = page.evaluate("""() => {
                const results = [];
                const btns = document.querySelectorAll('button, [role="button"]');
                for (const btn of btns) {
                    const txt = (btn.textContent || '').trim();
                    const aria = (btn.getAttribute('aria-label') || '').toLowerCase();
                    const rect = btn.getBoundingClientRect();
                    if (rect.width < 15 || rect.height < 15 || rect.width > 120) continue;
                    if (rect.top < 0 || rect.top > window.innerHeight) continue;
                    if (txt === '+' || txt === '＋' || aria.includes('add') || aria.includes('plus') ||
                        aria.includes('increase') || aria.includes('increment')) {
                        results.push({x: rect.x + rect.width/2, y: rect.y + rect.height/2});
                    }
                }
                return results;
            }""")
            if plus_btns and len(plus_btns) >= 3:
                to_click = random.randint(min(5, len(plus_btns)), min(8, len(plus_btns)))
                for i in range(to_click):
                    page.mouse.click(plus_btns[i]['x'], plus_btns[i]['y'])
                    human_delay(0.3, 0.5)
                count += 1
                log("info", f"[FORM] >>> COUNTER: clicked {to_click} of {len(plus_btns)} '+' buttons")
            elif plus_btns and len(plus_btns) >= 1:
                btn = plus_btns[0]
                clicks = random.randint(5, 8)
                for i in range(clicks):
                    page.mouse.click(btn['x'], btn['y'])
                    human_delay(0.15, 0.3)
                count += 1
                log("info", f"[FORM] >>> COUNTER: clicked single '+' {clicks} times")
        except: pass

    # Pattern 3: Numbered clickable items (e.g. 1-10)
    if count == 0:
        try:
            numbered = page.evaluate("""() => {
                const allEls = document.querySelectorAll('button, [role="button"], div, span, a');
                const results = [];
                for (const el of allEls) {
                    const txt = (el.textContent || '').trim();
                    if (!/^\\d{1,2}$/.test(txt)) continue;
                    const rect = el.getBoundingClientRect();
                    if (rect.width < 15 || rect.height < 15 || rect.width > 200) continue;
                    if (rect.top < 0 || rect.top > window.innerHeight) continue;
                    const num = parseInt(txt);
                    if (num >= 1 && num <= 15) {
                        results.push({num, x: rect.x + rect.width/2, y: rect.y + rect.height/2});
                    }
                }
                return results;
            }""")
            if numbered and len(numbered) >= 3:
                numbered.sort(key=lambda x: x['num'])
                idx = max(0, int(len(numbered) * 0.6))
                target = numbered[idx]
                page.mouse.click(target['x'], target['y'])
                count += 1
                log("info", f"[FORM] >>> COUNTER: clicked number {target['num']}")
        except: pass

    return count

def has_visible_inputs(page):
    """Check if there are visible, real input fields on this page"""
    all_sels = [
        'input[type="text"]', 'input[type="number"]', 'input[type="email"]',
        'input[type="tel"]', 'input[type="password"]', 'input:not([type])',
        'input[type="range"]', 'input[type="date"]', 'select', 'textarea',
        '[contenteditable="true"]', '[role="spinbutton"]', '[role="textbox"]',
    ]
    for sel in all_sels:
        for el in get_visible(page, sel):
            try:
                box = el.bounding_box()
                if box and box['width'] > 30 and box['height'] > 10:
                    # Skip already filled
                    try:
                        val = page.evaluate("el => el.value || el.textContent || ''", el)
                        if val.strip() and sel not in ['input[type="range"]']:
                            continue
                    except: pass
                    log("info", f"[PRE] Visible input detected: {sel} (size {int(box['width'])}x{int(box['height'])})")
                    return True
            except: pass
    return False

# ─────────────────────────────────────────────
# CLICK HELPERS
# ─────────────────────────────────────────────
HEADER_WORDS = [
    'select all', 'select problem', 'choose all', 'pick all',
    'select areas', 'select options', 'tap all', 'select multiple',
    'select', 'choose areas'
]

def is_header_option(text):
    tl = text.lower().strip()
    return any(tl == h or tl.startswith(h) for h in HEADER_WORDS)

def filter_real_options(options):
    """Remove header-like options, keep real answers"""
    real = [(i, o) for i, o in enumerate(options) if not is_header_option(o)]
    return real if real else list(enumerate(options))

def click_next(page):
    """Find and click Continue/Next button. Returns True if found."""
    btn_texts = [
        'continue', 'next', "let's go", "let's start", 'start',
        'get my plan', 'see my plan', 'get started', 'proceed',
        'submit', 'done', 'finish', 'ok', 'okay', 'got it',
        'confirm', 'show my plan', 'build my plan',
    ]
    # Words that indicate the element is NOT a real Continue button
    skip_words = ['terms', 'privacy', 'policy', 'cookie', 'legal', 'by continuing']

    for text in btn_texts:
        for tag in ['button', 'a', '[role="button"]', '[type="submit"]']:
            try:
                for el in get_visible(page, f"{tag}:has-text('{text}')"):
                    box = el.bounding_box()
                    if box and box['width'] > 30 and box['height'] > 10:
                        # Check if this is actually a consent/terms link
                        full_text = page.evaluate("el => el.textContent.toLowerCase().trim().substring(0, 200)", el)
                        if any(sw in full_text for sw in skip_words):
                            continue
                        # Also skip links that navigate to terms/policy pages
                        href = page.evaluate("el => (el.getAttribute('href') || '').toLowerCase()", el)
                        if any(sw in href for sw in ['terms', 'privacy', 'policy', 'cookie']):
                            continue
                        el.scroll_into_view_if_needed()
                        human_delay(0.2, 0.4)
                        el.click()
                        log("info", f"[NEXT] Clicked: '{text}'")
                        return True
            except: continue

    # JS fallback — more careful to avoid consent links
    try:
        result = page.evaluate("""() => {
            const texts = ['continue','next',"let's go",'start','get my plan',
                           'get started','submit','done','ok','got it','confirm',
                           'show my plan','build my plan'];
            const skipWords = ['terms', 'privacy', 'policy', 'cookie', 'legal',
                               'by continuing', 'agree to our'];
            const els = Array.from(document.querySelectorAll(
                'button, a, [role=button], [type=submit], [class*=btn], [class*=button]'
            ));
            for (const el of els) {
                const t = el.textContent.toLowerCase().trim();
                const b = el.getBoundingClientRect();
                const visible = el.offsetParent !== null && b.width > 30 && b.height > 10;
                if (!visible) continue;
                // Skip elements with consent/terms text
                if (skipWords.some(sw => t.includes(sw))) continue;
                // Skip links to terms/policy pages
                const href = (el.getAttribute('href') || '').toLowerCase();
                if (['terms','privacy','policy','cookie'].some(w => href.includes(w))) continue;
                // The button text should be SHORT (real buttons are concise)
                if (t.length > 50) continue;
                if (texts.some(x => t.includes(x))) {
                    el.click();
                    return el.textContent.trim().substring(0,40);
                }
            }
            return null;
        }""")
        if result:
            log("info", f"[NEXT] JS clicked: '{result}'")
            return True
    except: pass

    log("warn", "[NEXT] No Continue button found")
    return False

def click_card(page, dom_idx, options):
    """Click a custom clickable card/button by matching its text content.
    Uses Playwright mouse.click for proper event dispatch (works with React/Vue/Angular)."""
    if dom_idx >= len(options):
        return False
    target_text = options[dom_idx].strip()
    log("info", f"[CARD] Looking for card with text: '{target_text}'")
    try:
        # Phase 1: Find element coordinates via JS (standard selectors)
        coords = page.evaluate("""(targetText) => {
            const targetLower = targetText.toLowerCase().trim();
            const skip = ['terms','privacy','policy','cookie','legal','nav','header','footer','menu','logo'];
            const candidates = Array.from(document.querySelectorAll(
                'a, button, [role="button"], [role="link"], [onclick], [tabindex], ' +
                'div[class*="card"], div[class*="option"], div[class*="item"], div[class*="block"], ' +
                'div[class*="btn"], div[class*="select"], div[class*="age"], div[class*="answer"], ' +
                'div[class*="choice"], div[class*="variant"], div[class*="quiz"], ' +
                'li[class], span[class*="btn"], span[class*="option"]'
            ));
            for (const el of candidates) {
                const rect = el.getBoundingClientRect();
                if (rect.width < 50 || rect.height < 25 || rect.top < 50 || rect.top > 900) continue;
                const style = window.getComputedStyle(el);
                if (style.display === 'none' || style.visibility === 'hidden') continue;
                const text = el.textContent.trim();
                const tag = el.tagName.toLowerCase();
                const isClickable = tag === 'a' || tag === 'button' ||
                    style.cursor === 'pointer' || el.getAttribute('role') === 'button' ||
                    el.getAttribute('tabindex') !== null;
                if (!isClickable) continue;
                const cl = (el.className || '').toLowerCase();
                if (skip.some(s => cl.includes(s))) continue;
                if (text.toLowerCase().trim() === targetLower ||
                    text.toLowerCase().includes(targetLower) ||
                    targetLower.includes(text.toLowerCase().trim())) {
                    el.scrollIntoView({block: 'center'});
                    const r2 = el.getBoundingClientRect();
                    return {x: r2.x + r2.width/2, y: r2.y + r2.height/2, text: text.substring(0, 60)};
                }
            }
            return null;
        }""", target_text)
        if coords:
            page.mouse.click(coords['x'], coords['y'])
            human_delay(0.2, 0.4)
            log("info", f"[CARD] >>> CLICKED card: '{coords['text']}'")
            return True

        # Phase 2: Broader search — ANY element matching text (handles React components, Web Components)
        coords2 = page.evaluate("""(targetText) => {
            const targetLower = targetText.toLowerCase().trim();
            const skip = ['nav','header','footer','menu','logo'];
            const skipText = ['terms of use','privacy policy','cookie policy','need help','help'];
            // Search ALL visible elements with short text
            const all = document.querySelectorAll('a, button, div, span, li, section, article, [role]');
            const matches = [];
            for (const el of all) {
                const rect = el.getBoundingClientRect();
                if (rect.width < 50 || rect.height < 25 || rect.top < 50 || rect.top > 900) continue;
                const style = window.getComputedStyle(el);
                if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
                const text = el.textContent.trim();
                if (text.length < 2 || text.length > 80) continue;
                const cl = (el.className || '').toLowerCase();
                const id = (el.id || '').toLowerCase();
                if (skip.some(s => cl.includes(s) || id.includes(s))) continue;
                if (skipText.some(s => text.toLowerCase() === s)) continue;
                const tl = text.toLowerCase().trim();
                if (tl === targetLower || tl.includes(targetLower) || targetLower.includes(tl)) {
                    // Prefer smaller/more specific elements (avoid large containers)
                    const area = rect.width * rect.height;
                    matches.push({el, area, text, rect});
                }
            }
            if (matches.length === 0) return null;
            // Pick the smallest matching element (most specific)
            matches.sort((a, b) => a.area - b.area);
            const best = matches[0];
            best.el.scrollIntoView({block: 'center'});
            const r = best.el.getBoundingClientRect();
            return {x: r.x + r.width/2, y: r.y + r.height/2, text: best.text.substring(0, 60)};
        }""", target_text)
        if coords2:
            page.mouse.click(coords2['x'], coords2['y'])
            human_delay(0.2, 0.4)
            log("info", f"[CARD] >>> CLICKED card (broad): '{coords2['text']}'")
            return True

    except Exception as e:
        log("error", f"[CARD] Error: {e}")
    return False

def click_radio(page, dom_idx, options):
    """Click a single-choice (radio) answer by DOM index"""
    radio_sels = [
        "label:has(input[type='radio'])",
        "[role='radio']",
        "[class*='quiz-option']",
        "[class*='option-card']",
        "[class*='answer-option']",
        "[class*='option--']",
        "[class*='answer--']",
        "[class*='choice']",
    ]
    for sel in radio_sels:
        els = get_visible(page, sel)
        if len(els) > dom_idx:
            try:
                el = els[dom_idx]
                el.scroll_into_view_if_needed()
                human_delay(0.2, 0.5)
                el.click()
                label = options[dom_idx] if dom_idx < len(options) else f"idx={dom_idx}"
                log("info", f"[CLICK] >>> SELECTED: [{label}] via '{sel}' idx={dom_idx}")
                return True
            except: continue
    # Fallback: try card click for custom card-style options
    if click_card(page, dom_idx, options):
        return True
    return False

def click_checkbox_option(page, dom_idx, options):
    """Click a checkbox answer by DOM index"""
    cb_sels = [
        "label:has(input[type='checkbox'])",
        "[role='checkbox']",
        "input[type='checkbox']",
    ]
    for sel in cb_sels:
        els = get_visible(page, sel)
        if len(els) > dom_idx:
            try:
                el = els[dom_idx]
                el.scroll_into_view_if_needed()
                human_delay(0.2, 0.4)
                el.click()
                label = options[dom_idx] if dom_idx < len(options) else f"idx={dom_idx}"
                log("info", f"[CLICK] >>> SELECTED: [{label}] via '{sel}' idx={dom_idx}")
                return True
            except: continue
    return False

def js_fallback_click(page, idx=0):
    """Last resort: JS click on interactive elements"""
    try:
        result = page.evaluate(f"""() => {{
            const candidates = Array.from(document.querySelectorAll(
                '[class*=option], [class*=answer], [class*=choice], label, [role=radio], [role=checkbox]'
            )).filter(el => {{
                const s = window.getComputedStyle(el);
                const b = el.getBoundingClientRect();
                return s.cursor === 'pointer' && b.width > 40 && b.height > 20
                    && b.top > 50 && b.top < 800;
            }});
            const el = candidates[{idx}];
            if (el) {{ el.click(); return el.textContent.trim().substring(0,50); }}
            return null;
        }}""")
        if result:
            log("info", f"[CLICK] JS fallback: '{result}'")
            return True
    except: pass
    return False

# ─────────────────────────────────────────────
# SCREENSHOT
# ─────────────────────────────────────────────
def take_screenshot(page, step, screen_type, funnel_dir, funnel_id):
    safe  = re.sub(r'[^a-z0-9_]', '', screen_type.lower()) or 'other'
    fname = f"{step:02d}_{safe}.png"
    path  = os.path.join(funnel_dir, fname)
    try:
        page.screenshot(path=path, full_page=False)
        log("info",    f"[SCREENSHOT] Saved: {fname}")
        send_screenshot(path, step, safe, funnel_id)
        # Copy to classified folder
        cl_dir = os.path.join(RESULTS_DIR, '_classified', safe)
        os.makedirs(cl_dir, exist_ok=True)
        shutil.copy2(path, os.path.join(cl_dir, f"{funnel_id}_{fname}"))
        return path
    except Exception as e:
        log("error", f"[SCREENSHOT] Error: {e}")
        return None

# ─────────────────────────────────────────────
# MAIN FUNNEL SCANNER
# ─────────────────────────────────────────────
def get_question_text(page):
    """Extract the main question text from the page using DOM analysis"""
    try:
        return page.evaluate("""() => {
            // Strategy 1: Look for common question selectors
            const selectors = [
                'h1', 'h2', 'h3',
                '[class*="question"]', '[class*="title"]', '[class*="heading"]',
                '[class*="quiz-question"]', '[class*="step-title"]',
                '[data-testid*="question"]', '[data-testid*="title"]',
            ];
            for (const sel of selectors) {
                const els = document.querySelectorAll(sel);
                for (const el of els) {
                    const rect = el.getBoundingClientRect();
                    if (rect.width < 50 || rect.height < 10) continue;
                    if (rect.top > 500) continue;  // question should be near top
                    const text = el.textContent.trim();
                    if (text.length > 5 && text.length < 300) {
                        // Skip if it looks like a button or option
                        const tag = el.tagName.toLowerCase();
                        if (tag === 'button' || tag === 'a') continue;
                        const cl = (el.className || '').toLowerCase();
                        if (cl.includes('option') || cl.includes('answer') || cl.includes('choice')) continue;
                        return text;
                    }
                }
            }
            // Strategy 2: Get the largest visible text near the top
            const allText = document.querySelectorAll('p, span, div, h1, h2, h3, h4');
            let best = '';
            let bestScore = 0;
            for (const el of allText) {
                const rect = el.getBoundingClientRect();
                if (rect.width < 100 || rect.height < 10 || rect.top > 400) continue;
                const text = el.textContent.trim();
                if (text.length < 10 || text.length > 300) continue;
                const fontSize = parseFloat(window.getComputedStyle(el).fontSize) || 12;
                const score = fontSize * (1 - rect.top / 500);
                if (score > bestScore && el.children.length < 5) {
                    bestScore = score;
                    best = text;
                }
            }
            return best || '';
        }""")
    except:
        return ''

def detect_screen_dom(page):
    """DOM-based screen type detection — more accurate than vision AI"""
    try:
        # Check for paywall indicators (require price symbols or multiple signals)
        text = page.evaluate("() => document.body ? document.body.innerText.substring(0, 3000) : ''")
        tl = text.lower()
        current_url = page.url.lower()

        # Strong paywall signals: price symbols near pricing words
        has_price_symbol = bool(re.search(r'[\$€£₽]\s*\d', tl)) or bool(re.search(r'\d+\s*[\$€£₽]', tl))
        paywall_words = ['subscription', 'billing', 'purchase', 'total price', 'checkout',
                         'payment', 'credit card', 'debit card', 'your plan', 'premium',
                         'get my plan', 'get your plan', 'start my plan', 'claim your plan',
                         'special offer', 'limited offer', 'discount', 'save now',
                         'money-back', 'money back', 'guarantee', 'refund']
        paywall_price_words = ['per month', 'per week', '/mo', '$/month', '/week', '/month',
                               'per year', '/year', 'billed monthly', 'billed annually',
                               'one-time', 'today only', 'original price', 'total:']
        # URL signals — "final", "checkout", "payment", "offer", "pricing"
        paywall_url_words = ['/final', '/checkout', '/payment', '/offer', '/pricing',
                             '/subscribe', '/purchase', '/plan']
        has_paywall_word = any(w in tl for w in paywall_words)
        has_price_word = any(w in tl for w in paywall_price_words)
        has_paywall_url = any(w in current_url for w in paywall_url_words)

        # Require: price symbol + any signal, OR paywall word + price word, OR 2+ signals, OR paywall URL + any signal
        paywall_score = int(has_price_symbol) + int(has_paywall_word) + int(has_price_word) + int(has_paywall_url)
        if paywall_score >= 2 or (has_price_symbol and has_price_word) or (has_paywall_url and (has_paywall_word or has_price_symbol)):
            return {'type': 'paywall', 'question_text': '', 'answer_options': [], 'is_multiselect': False, 'has_continue_button': False}

        # Check for email input
        if get_visible(page, 'input[type="email"]'):
            q = get_question_text(page)
            return {'type': 'email', 'question_text': q or 'email', 'answer_options': [], 'is_multiselect': False, 'has_continue_button': True}

        # Check for date inputs
        if get_visible(page, 'input[type="date"]'):
            q = get_question_text(page)
            return {'type': 'input', 'question_text': q or 'date of birth', 'answer_options': [], 'is_multiselect': False, 'has_continue_button': True}

        # Check for text/number inputs
        inputs = get_visible(page, 'input[type="text"], input[type="number"], input[type="tel"]')
        real_inputs = []
        for el in inputs:
            try:
                box = el.bounding_box()
                if box and box['width'] > 30 and box['height'] > 10:
                    real_inputs.append(el)
            except: pass
        if real_inputs:
            q = get_question_text(page)
            return {'type': 'input', 'question_text': q, 'answer_options': [], 'is_multiselect': False, 'has_continue_button': True}

        # Check for checkboxes (quiz answers, not consent)
        checkboxes = get_visible(page, 'input[type="checkbox"], [role="checkbox"]')
        # Filter out consent-only checkboxes
        quiz_checkboxes = []
        consent_words_set = {'terms', 'privacy', 'agree', 'consent', 'gdpr', 'policy',
                             'accept', 'legal', 'rules', 'subscribe', 'newsletter', 'cookie'}
        for cb in checkboxes:
            try:
                lbl = page.evaluate("""el => {
                    const lbl = el.closest('label') || el.parentElement;
                    return lbl ? lbl.textContent.trim().substring(0, 120).toLowerCase() : '';
                }""", cb)
                is_consent = any(w in lbl for w in consent_words_set)
                if not is_consent:
                    quiz_checkboxes.append(cb)
            except:
                quiz_checkboxes.append(cb)
        if len(quiz_checkboxes) >= 2:
            options = []
            for cb in quiz_checkboxes[:10]:
                try:
                    label = page.evaluate("""el => {
                        const lbl = el.closest('label') || el.parentElement;
                        return lbl ? lbl.textContent.trim().substring(0, 80) : '';
                    }""", cb)
                    if label:
                        options.append(label)
                except: pass
            if options:
                q = get_question_text(page)
                return {'type': 'checkbox', 'question_text': q, 'answer_options': options, 'is_multiselect': True, 'has_continue_button': True}

        # Check for radio buttons / quiz options
        radios = get_visible(page, "input[type='radio'], [role='radio'], [class*='quiz-option'], [class*='option-card'], [class*='answer-option'], [class*='choice']")
        if radios:
            options = []
            for r in radios[:10]:
                try:
                    label = page.evaluate("""el => {
                        const lbl = el.closest('label') || el.parentElement;
                        return lbl ? lbl.textContent.trim().substring(0, 80) : '';
                    }""", r)
                    if label:
                        options.append(label)
                except: pass
            q = get_question_text(page)
            return {'type': 'question', 'question_text': q, 'answer_options': options, 'is_multiselect': False, 'has_continue_button': False}

        # Check for custom clickable cards/buttons (age selection, quiz start pages)
        # Phase 1: Standard selectors with clickability check
        card_result = page.evaluate("""() => {
            const skipCl = ['nav','header','footer','menu','logo','cookie','consent','privacy','close','dismiss'];
            const skipText = ['cookie','accept all','reject all','preferences','manage cookies','need help'];
            const skipHref = ['terms','privacy','cookie','policy','help','login','sign'];

            function getCards(selectors, requireClickable) {
                const candidates = Array.from(document.querySelectorAll(selectors));
                const cards = [];
                const seenText = new Set();
                for (const el of candidates) {
                    const rect = el.getBoundingClientRect();
                    if (rect.width < 50 || rect.height < 25 || rect.top < 50 || rect.top > 900) continue;
                    const style = window.getComputedStyle(el);
                    if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
                    const text = el.textContent.trim();
                    if (text.length < 2 || text.length > 80) continue;
                    if (text.split(' ').length > 12) continue;
                    const tag = el.tagName.toLowerCase();
                    if (requireClickable) {
                        const isClickable = tag === 'a' || tag === 'button' ||
                            style.cursor === 'pointer' || el.getAttribute('role') === 'button' ||
                            el.getAttribute('role') === 'link' || el.getAttribute('tabindex') !== null ||
                            el.onclick || el.getAttribute('onclick');
                        if (!isClickable) continue;
                    }
                    const cl = (el.className || '').toLowerCase();
                    const id = (el.id || '').toLowerCase();
                    if (skipCl.some(s => cl.includes(s) || id.includes(s))) continue;
                    const href = (el.getAttribute('href') || '').toLowerCase();
                    if (skipHref.some(w => href.includes(w))) continue;
                    const tl = text.toLowerCase();
                    if (skipText.some(s => tl.includes(s))) continue;
                    // Deduplicate — skip if we already have an element with exactly this text
                    const textKey = tl.replace(/\\s+/g, ' ');
                    if (seenText.has(textKey)) continue;
                    seenText.add(textKey);
                    cards.push({text: text.substring(0, 80), top: rect.top, height: rect.height, width: rect.width});
                }
                return cards;
            }

            function groupCards(cards) {
                if (cards.length < 2) return null;
                const groups = [];
                const used = new Set();
                for (let i = 0; i < cards.length; i++) {
                    if (used.has(i)) continue;
                    const group = [cards[i]];
                    used.add(i);
                    for (let j = i + 1; j < cards.length; j++) {
                        if (used.has(j)) continue;
                        if (Math.abs(cards[j].height - cards[i].height) < 25 &&
                            Math.abs(cards[j].width - cards[i].width) < 120) {
                            group.push(cards[j]);
                            used.add(j);
                        }
                    }
                    if (group.length >= 2) groups.push(group);
                }
                if (groups.length === 0) return null;
                groups.sort((a, b) => b.length - a.length);
                return groups[0].map(c => c.text);
            }

            // Phase 1: Standard selectors
            const sel1 = 'a, button, [role="button"], [role="link"], [onclick], [tabindex], ' +
                'div[class*="card"], div[class*="option"], div[class*="item"], div[class*="block"], ' +
                'div[class*="btn"], div[class*="select"], div[class*="age"], div[class*="answer"], ' +
                'div[class*="choice"], div[class*="variant"], div[class*="quiz"], div[class*="step"], ' +
                'li[class], span[class*="btn"], span[class*="option"]';
            let result = groupCards(getCards(sel1, true));
            if (result) return result;

            // Phase 2: Broader — any element with cursor:pointer or that's an a/button (relaxed selectors)
            const sel2 = 'a, button, [role="button"], [role="link"], [tabindex="0"], ' +
                'div, span, li, section, article';
            result = groupCards(getCards(sel2, true));
            if (result) return result;

            // Phase 3: Even broader — look for groups of visible elements in content area
            // without requiring cursor:pointer (handles React/Vue components with JS event listeners)
            const allEls = document.querySelectorAll('a, button, div, span, li');
            const contentCards = [];
            const seenText3 = new Set();
            for (const el of allEls) {
                const rect = el.getBoundingClientRect();
                if (rect.width < 80 || rect.height < 30 || rect.top < 100 || rect.top > 800) continue;
                // Must be in the content column (not sidebar elements)
                if (rect.left > 500) continue;
                const style = window.getComputedStyle(el);
                if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
                const text = el.textContent.trim();
                if (text.length < 3 || text.length > 50) continue;
                if (text.split(' ').length > 8) continue;
                // Skip if this element has many child elements (likely a container, not a button)
                if (el.children.length > 5) continue;
                const cl = (el.className || '').toLowerCase();
                const id = (el.id || '').toLowerCase();
                if (skipCl.some(s => cl.includes(s) || id.includes(s))) continue;
                const tl = text.toLowerCase();
                if (skipText.some(s => tl.includes(s))) continue;
                const textKey = tl.replace(/\\s+/g, ' ');
                if (seenText3.has(textKey)) continue;
                seenText3.add(textKey);
                contentCards.push({text: text.substring(0, 80), top: rect.top, height: rect.height, width: rect.width});
            }
            return groupCards(contentCards);
        }""")
        if card_result and len(card_result) >= 2:
            q = get_question_text(page)
            log("info", f"[DOM] Detected {len(card_result)} clickable cards: {card_result[:5]}")
            return {'type': 'question', 'question_text': q or 'Select an option',
                    'answer_options': card_result, 'is_multiselect': False,
                    'has_continue_button': False, '_card_mode': True}

        # Check for counter/stepper elements (e.g. water glasses with +/- buttons)
        counter_detected = page.evaluate("""() => {
            // Pattern 1: Multiple "+" buttons (like water glass counters)
            const allEls = document.querySelectorAll('button, [role="button"], div, span, svg');
            let plusCount = 0;
            for (const el of allEls) {
                const txt = (el.textContent || '').trim();
                const cls = (el.className || '').toString().toLowerCase();
                const aria = (el.getAttribute('aria-label') || '').toLowerCase();
                const rect = el.getBoundingClientRect();
                if (rect.width < 10 || rect.height < 10 || rect.width > 200) continue;
                if (rect.top < 0 || rect.top > window.innerHeight) continue;
                if (txt === '+' || txt === '＋' || aria.includes('add') || aria.includes('plus') ||
                    cls.includes('plus') || cls.includes('add') || cls.includes('increment')) {
                    plusCount++;
                }
            }
            if (plusCount >= 3) return {type: 'plus_buttons', count: plusCount};

            // Pattern 2: Numbered clickable items in a grid
            const numbered = document.querySelectorAll('[class*="glass"], [class*="cup"], [class*="water"], [class*="counter"], [class*="quantity"], [class*="stepper"]');
            if (numbered.length >= 3) return {type: 'numbered', count: numbered.length};

            // Pattern 3: SVG "+" icons inside clickable containers
            const svgPlus = document.querySelectorAll('svg');
            let svgPlusCount = 0;
            for (const svg of svgPlus) {
                const parent = svg.closest('button, [role="button"], div[class*="glass"], div[class*="cup"], div[class*="water"]');
                if (!parent) continue;
                const rect = parent.getBoundingClientRect();
                if (rect.width > 10 && rect.height > 10 && rect.width < 200) {
                    // Check if SVG contains a plus/cross shape (line elements or path with +)
                    const lines = svg.querySelectorAll('line, path');
                    if (lines.length >= 1) svgPlusCount++;
                }
            }
            if (svgPlusCount >= 3) return {type: 'svg_plus', count: svgPlusCount};

            return null;
        }""")
        if counter_detected:
            q = get_question_text(page)
            log("info", f"[DOM] Counter/stepper detected: {counter_detected}")
            return {'type': 'input', 'question_text': q or 'counter', 'answer_options': [],
                    'is_multiselect': False, 'has_continue_button': True, '_counter_mode': True}

        # Default: info screen (just a Continue button)
        return {'type': 'info', 'question_text': '', 'answer_options': [], 'is_multiselect': False, 'has_continue_button': True}
    except Exception as e:
        log("error", f"[DOM] Detection error: {e}")
        return _default_vision()


def scan_funnel(page, url, funnel_id, funnel_dir, use_ai=True):
    log("info", "=" * 60)
    log("info", f"[FUNNEL] {url}")
    log("info", f"[MODE] {'DOM + Polza.ai (DeepSeek)' if use_ai else 'DOM + Heuristic'}")
    log("info", "=" * 60)

    # Navigate to URL
    try:
        page.goto(url, wait_until='domcontentloaded', timeout=35000)
        human_delay(3.0, 5.0)
    except Exception as e:
        log("error", f"[NAV] Load error: {e}")
        try:
            page.goto(url, wait_until='load', timeout=25000)
            human_delay(2.0, 3.0)
        except Exception as e2:
            log("error", f"[NAV] Retry failed: {e2}")
            return 0

    cur = page.url
    log("info", f"[NAV] Loaded: {cur}")

    if cur.startswith('chrome-error') or cur == 'about:blank':
        log("error", f"[NAV] Failed to load page: {cur}")
        return 0

    human_delay(1.5, 2.5)
    close_popups(page)
    accept_consents(page)
    human_delay(0.5, 1.0)

    screenshots  = 0
    consec_url   = 0
    last_url     = ""
    url_visit    = {}
    input_retries = 0  # Track consecutive input-fill failures on same page

    for step in range(1, MAX_STEPS + 1):
        log("info", f"\n===== Step {step}/{MAX_STEPS} =====")

        cur_url = page.url
        log("info", f"[URL] {cur_url[:120]}")

        # Track consecutive same-URL visits
        if cur_url == last_url:
            consec_url += 1
        else:
            consec_url = 0
            input_retries = 0  # Reset input retries on new page
        last_url = cur_url
        url_visit[cur_url] = url_visit.get(cur_url, 0) + 1

        log("info", f"[FP] url_count={url_visit[cur_url]}x consecutive_url={consec_url}")

        if consec_url >= 12:
            log("warn", f"[STUCK] URL repeated {consec_url}x — moving to next funnel")
            break

        # ── RECOVERY: when stuck, try aggressive recovery actions ──
        if consec_url >= 3 and consec_url % 3 == 0:
            recovered = recover_from_stuck(page, consec_url)
            if recovered:
                consec_url = 0
                continue

        close_popups(page)
        accept_consents(page)
        human_delay(0.5, 1.0)

        # ── PRIORITY 1: Handle visible input fields FIRST ──────────
        if has_visible_inputs(page) and input_retries < 3:
            log("info", "[PRE] >>> INPUT FIELDS DETECTED — filling now")
            n = handle_inputs(page)
            if n > 0:
                human_delay(0.5, 0.8)
                take_screenshot(page, step, 'input', funnel_dir, funnel_id)
                screenshots += 1
                log("success", f"[SAVED] Step {step}: input ({n} fields filled)")
                url_before = page.url
                click_next(page)
                human_delay(1.0, 1.5)
                if wait_for_url_change(page, url_before, 7):
                    log("info", "[CHANGE] Page changed after input fill!")
                    consec_url = 0
                    input_retries = 0
                else:
                    input_retries += 1
                    log("warn", f"[INPUT] Page did not change after input (retry {input_retries}/3)")
                continue
        elif input_retries >= 3:
            log("warn", "[INPUT] Max retries reached — skipping input, trying other actions")

        # ── PRIORITY 2: Screen analysis (DOM-based) ────────────
        log("info", f"[DOM] Analyzing step {step}...")
        vision = detect_screen_dom(page)

        stype    = vision.get('type', 'other')
        q_text   = vision.get('question_text', '').strip()
        options  = vision.get('answer_options', [])
        is_multi = vision.get('is_multiselect', False)

        log("info", f"[TYPE] {stype}")

        # ── PAYWALL → screenshot and stop ─────────────────────────
        if stype == 'paywall':
            take_screenshot(page, step, 'paywall', funnel_dir, funnel_id)
            screenshots += 1
            log("success", f"[DONE] Paywall reached at step {step}!")
            break

        # ── Take the real screenshot for this step ─────────────────
        take_screenshot(page, step, stype, funnel_dir, funnel_id)
        screenshots += 1
        log("success", f"[SAVED] Step {step}: {stype}")

        url_before = page.url
        changed    = False

        # ── ACT based on screen type ───────────────────────────────

        if stype == 'info':
            log("info", "[ACTION] Info screen — clicking Continue")
            human_delay(0.8, 1.5)
            click_next(page)
            changed = wait_for_url_change(page, url_before, 6)

        elif stype == 'email':
            log("info", "[ACTION] Email screen — filling email")
            try:
                el = page.query_selector('input[type="email"]')
                if el and is_visible(el):
                    fill_input(el, PERSONA['email'], page)
            except:
                handle_inputs(page)
            human_delay(0.5, 0.8)
            click_next(page)
            changed = wait_for_url_change(page, url_before, 6)

        elif stype == 'input':
            log("info", "[ACTION] Input screen — filling fields")
            handle_inputs(page)
            human_delay(0.5, 0.8)
            click_next(page)
            changed = wait_for_url_change(page, url_before, 6)

        elif stype in ('question', 'checkbox'):
            is_card_mode = vision.get('_card_mode', False)
            # Filter out header-like options before sending to AI
            real_opts  = filter_real_options(options)
            real_texts = [o for _, o in real_opts]

            if real_texts and q_text and use_ai:
                chosen_idx, chosen_text, reason = call_ai(q_text, real_texts)
                dom_idx = real_opts[chosen_idx][0]
                log("info", f"[ACTION] AI chose: [{chosen_text}] → DOM idx={dom_idx}")
            elif real_texts and q_text:
                chosen_idx, chosen_text, reason = _heuristic_choice(q_text, real_texts)
                dom_idx = real_opts[chosen_idx][0]
                log("info", f"[ACTION] Heuristic chose: [{chosen_text}] → DOM idx={dom_idx}")
            elif real_texts:
                # No question text — pick randomly from real options
                chosen_idx = random.randint(0, len(real_texts) - 1)
                dom_idx    = real_opts[chosen_idx][0]
                chosen_text = real_texts[chosen_idx]
                log("info", f"[ACTION] No question text — random choice: [{chosen_text}] dom_idx={dom_idx}")
            else:
                dom_idx, chosen_text = 0, ""
                log("warn", "[ACTION] No options found — using idx=0")

            if stype == 'checkbox' or is_multi:
                # Checkbox: click + ALWAYS press Continue
                clicked = click_checkbox_option(page, dom_idx, options)
                if not clicked:
                    js_fallback_click(page, dom_idx)
                human_delay(0.5, 1.0)
                log("info", "[ACTION] Checkbox: pressing Continue button")
                click_next(page)
                changed = wait_for_url_change(page, url_before, 8)
            elif is_card_mode:
                # Card mode: check consent boxes BEFORE clicking card (critical for sites like madmuscles)
                accept_consents(page)
                force_check_all_consents(page)  # Aggressive: handles hidden inputs, custom checkboxes
                human_delay(0.3, 0.5)
                clicked = click_card(page, dom_idx, options)
                if not clicked:
                    clicked = click_radio(page, dom_idx, options)
                if not clicked:
                    clicked = js_fallback_click(page, dom_idx)
                if clicked:
                    human_delay(0.5, 1.0)
                    changed = wait_for_url_change(page, url_before, 7)
                    if not changed:
                        click_next(page)
                        changed = wait_for_url_change(page, url_before, 5)
                else:
                    log("warn", "[ACTION] Could not click card — pressing Continue directly")
                    click_next(page)
                    changed = wait_for_url_change(page, url_before, 5)
            else:
                # Radio: click and wait for auto-advance
                clicked = click_radio(page, dom_idx, options)
                if not clicked:
                    clicked = js_fallback_click(page, dom_idx)

                if clicked:
                    human_delay(0.4, 0.8)
                    changed = wait_for_url_change(page, url_before, 5)
                    if not changed:
                        log("info", "[ACTION] No auto-advance — clicking Continue")
                        click_next(page)
                        changed = wait_for_url_change(page, url_before, 5)
                else:
                    log("warn", "[ACTION] Could not click — pressing Continue directly")
                    click_next(page)
                    changed = wait_for_url_change(page, url_before, 5)

        else:  # other
            log("info", "[ACTION] Unknown screen — trying Continue")
            human_delay(0.8, 1.3)
            if options:
                real_opts = filter_real_options(options)
                js_fallback_click(page, real_opts[0][0] if real_opts else 0)
                human_delay(0.5, 0.8)
            click_next(page)
            changed = wait_for_url_change(page, url_before, 5)

        # If URL didn't change, check content change (SPA detection)
        if not changed:
            human_delay(0.3, 0.5)
            fp_after = get_fingerprint(page)
            fp_key = '_fp_' + cur_url
            old_fp = url_visit.get(fp_key, '')
            if old_fp and fp_after != old_fp:
                changed = True
                log("info", "[CHANGE] Content changed (SPA)!")
            url_visit[fp_key] = fp_after

        if changed:
            log("info", "[CHANGE] Page changed!")
            consec_url = 0
        else:
            log("warn", f"[WARN] Page did NOT change (consecutive={consec_url})")

        human_delay(0.5, 1.2)

    log("info",    f"[FUNNEL DONE] {screenshots} screenshots")
    return screenshots

# ─────────────────────────────────────────────
# ENTRY POINT
# ─────────────────────────────────────────────
def main():
    global PERSONA, API_KEY, API_URL, API_MODEL, RESULTS_DIR
    # Init log file
    log_path = init_log_file()

    funnels     = FUNNELS
    results_dir = RESULTS_DIR
    use_ai      = True

    # Priority 1: config.json (lowest priority, base defaults)
    config_path = os.path.join(os.path.dirname(__file__), 'config.json')
    if os.path.exists(config_path):
        try:
            with open(config_path, 'r', encoding='utf-8') as f:
                cfg         = json.load(f)
            funnels     = cfg.get('funnels', funnels)
            results_dir = cfg.get('resultsDir', results_dir)
            if cfg.get('apiKey'):
                API_KEY = cfg['apiKey']
        except Exception as e:
            log("warn", f"Config file error: {e}")

    # Priority 2: CLI args from Electron (highest priority, overrides config.json)
    if len(sys.argv) > 1:
        try:
            cfg         = json.loads(sys.argv[1])
            funnels     = cfg.get('funnels', funnels)
            results_dir = cfg.get('resultsDir', results_dir)
            use_ai      = cfg.get('useAI', True)

            # AI API config from Electron
            if cfg.get('apiKey'):
                API_KEY = cfg['apiKey']
            if cfg.get('apiUrl'):
                API_URL = cfg['apiUrl']
            if cfg.get('apiModel'):
                API_MODEL = cfg['apiModel']

            # Apply user persona from Electron UI
            defaults = cfg.get('defaults', {})
            if defaults:
                if defaults.get('name'):       PERSONA['name']        = defaults['name']
                if defaults.get('email'):      PERSONA['email']       = defaults['email']
                if defaults.get('age'):        PERSONA['age']         = int(defaults['age'])
                if defaults.get('height'):     PERSONA['height']      = int(defaults['height'])
                if defaults.get('weight'):     PERSONA['weight']      = int(defaults['weight'])
                if defaults.get('goalWeight'): PERSONA['goal_weight'] = int(defaults['goalWeight'])
                if defaults.get('birthDate'):  PERSONA['birth_date']  = defaults['birthDate']
                if defaults.get('gender'):     PERSONA['gender']      = defaults['gender']
                if defaults.get('goal'):       PERSONA['goal']        = defaults['goal']
                if defaults.get('activity'):   PERSONA['activity']    = defaults['activity']
                log("info", f"[SYS] Persona: {PERSONA['name']}, {PERSONA['age']}y, "
                            f"{PERSONA['height']}cm/{PERSONA['weight']}kg, "
                            f"birth={PERSONA['birth_date']}, email={PERSONA['email']}")
        except Exception as e:
            log("warn", f"Config parse error: {e}")

    RESULTS_DIR = results_dir
    os.makedirs(results_dir, exist_ok=True)

    has_api = check_api() if API_KEY else False
    # Extract provider name from URL for logging
    _api_host = API_URL.split("//")[-1].split("/")[0] if API_URL else "unknown"
    log("info", f"[SYS] AI API: {_api_host} / {API_MODEL}")
    log("info", f"[SYS] AI status: {'OK' if has_api else 'NO KEY — heuristic mode'}")
    log("info", f"[SYS] Screen analysis: DOM-based (no vision AI needed)")

    if use_ai and not has_api:
        log("warn", "[SYS] API key not set or invalid — will use heuristic answer selection")
        log("warn", "[SYS] Enter API key and configure API URL/Model in Settings")

    log("info", f"[START] {len(funnels)} funnel(s) to scan")
    log("info", f"[DIR]   {results_dir}")
    log("info", f"[LOG]   {os.path.abspath(log_path)}")

    total = 0
    with sync_playwright() as pw:
        browser = pw.chromium.launch(headless=True, args=[
            '--no-sandbox',
            '--disable-blink-features=AutomationControlled',
            '--disable-dev-shm-usage',
            '--disable-web-security',
        ])

        for i, url in enumerate(funnels):
            log("info", f"\n{'='*60}")
            log("info", f"[FUNNEL {i+1}/{len(funnels)}] {url}")
            log("info", f"{'='*60}")

            ctx = browser.new_context(
                viewport={'width': IPHONE_W, 'height': IPHONE_H},
                user_agent=UA, has_touch=True, is_mobile=True,
                locale='en-US', timezone_id='America/New_York',
            )
            page = ctx.new_page()
            stealth_js(page)

            funnel_id  = re.sub(r'[^a-z0-9\-]', '-', url.lower().split('//')[-1])[:40].strip('-')
            funnel_dir = os.path.join(results_dir, funnel_id)
            os.makedirs(funnel_dir, exist_ok=True)

            try:
                n = scan_funnel(page, url, funnel_id, funnel_dir, use_ai and bool(API_KEY))
                total += n
            except Exception as e:
                log("error", f"[FUNNEL] Critical error: {e}")
                log("error", traceback.format_exc())
            finally:
                ctx.close()

        browser.close()

    log("info",    f"\n[ALL DONE] Total screenshots: {total}")
    log("info",    f"[DIR] {results_dir}")
    log("info",    f"[LOG] {os.path.abspath(log_path)}")
    log("success", f"Completed! {total} screenshots in {len(funnels)} funnels")

    # Close log file
    if LOG_FILE:
        try: LOG_FILE.close()
        except: pass

if __name__ == '__main__':
    main()
