const { chromium } = require('playwright');
const readline = require('readline');

async function findBackLaySelections(page) {
  return await page.evaluate(() => {
    function parsePriceValue(text) {
      const normalized = text.replace(',', '.').trim();
      const price = Number(normalized);
      return Number.isFinite(price) ? price : null;
    }

    function normalizeText(text) {
      return text.replace(/\s+/g, ' ').trim();
    }

    function classifyPriceType(element) {
      if (!element) return null;
      const candidates = [element];
      const parentHint = element.closest('[class*="back"], [class*="lay"], [aria-label*="back"], [aria-label*="lay"], [data-testid*="back"], [data-testid*="lay"]');
      if (parentHint) candidates.push(parentHint);
      let current = element.parentElement;
      for (let i = 0; i < 3 && current; i += 1, current = current.parentElement) {
        candidates.push(current);
      }

      for (const el of candidates) {
        if (!el) continue;
        const attrText = `${el.className || ''} ${el.getAttribute('aria-label') || ''} ${el.getAttribute('data-testid') || ''}`.toLowerCase();
        if (attrText.includes('back')) return 'back';
        if (attrText.includes('lay')) return 'lay';
        const style = window.getComputedStyle(el);
        const colors = `${style.backgroundColor} ${style.color} ${style.borderColor}`.toLowerCase();
        if (colors.includes('blue') || (colors.includes('rgb(0,') && colors.includes('255'))) return 'back';
        if (colors.includes('pink') || colors.includes('magenta') || (colors.includes('rgb(255,') && !colors.includes('255, 255, 255'))) return 'lay';
      }
      return null;
    }

    function findRowContainer(element) {
      if (!element) return null;
      return element.closest('tr, article, section, div[role="row"], div[role="listitem"], div[class*="runner"], div[class*="selection"]') || element.parentElement;
    }

    function getRunnerName(element) {
      if (!element) return null;
      const text = normalizeText(element.textContent || '');
      const match = text.match(/\b(Under|Over)\b/i);
      return match ? match[0] : null;
    }

    const selectionNodes = Array.from(document.querySelectorAll('span, div, button, a, p, strong'))
      .filter((node) => /\b(Under|Over)\b/i.test((node.textContent || '').trim()));

    const results = [];
    const seen = new Set();

    selectionNodes.forEach((node) => {
      const runnerName = getRunnerName(node);
      if (!runnerName) return;

      const container = findRowContainer(node);
      if (!container || seen.has(container)) return;
      seen.add(container);

      const priceNodes = Array.from(container.querySelectorAll('button, span, div, a'))
        .map((el) => ({ el, value: parsePriceValue(el.textContent || '') }))
        .filter((item) => item.value !== null);

      let back = null;
      let lay = null;
      const logs = [];

      priceNodes.forEach(({ el, value }) => {
        const type = classifyPriceType(el);
        if (type === 'back' && back === null) {
          back = value;
          logs.push(`found back ${value}`);
        }
        if (type === 'lay' && lay === null) {
          lay = value;
          logs.push(`found lay ${value}`);
        }
      });

      results.push({ name: runnerName, back, lay, rowText: normalizeText(container.textContent || ''), logs });
    });

    return {
      results,
      pageText: document.body.innerText || document.body.textContent || ''
    };
  });
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  console.log('Opening betfair.it in headless browser...');
  await page.goto('https://www.betfair.it/', { waitUntil: 'domcontentloaded' });
  console.log('Page opened successfully. Fai login manuale e naviga sul mercato desiderato.');
  console.log('Premi "L" per leggere le quote BACK/LAY dalla pagina corrente.');
  console.log('Premi "Q" per chiudere.');

  readline.emitKeypressEvents(process.stdin);
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(true);
  }

  process.stdin.on('keypress', async (str, key) => {
    if (!key) return;
    const pressed = (key.name || str || '').toLowerCase();
    if (pressed === 'q') {
      console.log('Chiusura browser...');
      await browser.close();
      process.exit(0);
    }

    if (pressed === 'l') {
      console.log('Rilevo quote dalla pagina corrente...');
      const { results, pageText } = await findBackLaySelections(page);
      console.log('--- Tutti i testi presenti nella pagina ---');
      console.log(pageText);
      console.log('--- Fine testo pagina ---');

      if (!results || results.length === 0) {
        console.log('Nessuna selezione Under/Over trovata o quote Back/Lay non identificate.');
        return;
      }

      console.log(`Trovate ${results.length} selezioni:`);
      results.forEach(({ name, back, lay, logs }) => {
        const backText = back !== null ? back : 'n/a';
        const layText = lay !== null ? lay : 'n/a';
        console.log(`${name}: back ${backText} lay ${layText}`);
        if (logs && logs.length) {
          console.log(`  log: ${logs.join(', ')}`);
        }
      });
    }
  });

  // Mantieni lo script in esecuzione finché l'utente non preme Q
  await new Promise(() => {});
}

main().catch((error) => {
  console.error('Errore nello script:', error);
  process.exit(1);
});
