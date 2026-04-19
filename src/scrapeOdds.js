const { chromium } = require('playwright');

function parsePriceValue(text) {
  const normalized = text.replace(',', '.').trim();
  const price = Number(normalized);
  return Number.isFinite(price) ? price : null;
}

function classifyPriceType(node) {
  const label = (node.getAttribute('aria-label') || node.className || '').toLowerCase();
  if (label.includes('back')) return 'back';
  if (label.includes('lay')) return 'lay';

  const bgColor = window.getComputedStyle(node).backgroundColor || '';
  if (/rgb\(.*(0,\s*\d+\s*,\s*\d+|\d+\s*,\s*\d+\s*,\s*255).*\)/.test(bgColor)) {
    return 'back';
  }
  if (/rgb\(.*(255,\s*\d+\s*,\s*\d+|\d+\s*,\s*0,\s*\d+).*\)/.test(bgColor)) {
    return 'lay';
  }

  const parentLabel = node.closest('[aria-label], [class*="back"], [class*="lay"]');
  if (parentLabel) {
    return classifyPriceType(parentLabel);
  }

  return null;
}

function getRunnerName(row) {
  const text = Array.from(row.querySelectorAll('span, div, button, p, h1, h2, h3'))
    .map((el) => el.textContent.trim())
    .filter((value) => value && !/^\d+(?:[.,]\d+)?$/.test(value));

  return text.find((value) => /^(Under|Over)\b/i.test(value)) || text[0] || null;
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  console.log('Opening betfair.it...');
  await page.goto('https://www.betfair.it/', { waitUntil: 'networkidle' });

  // Wait a bit for the main market content to load
  await page.waitForTimeout(7000);

  const marketResults = await page.evaluate(() => {
    function parsePriceValue(text) {
      const normalized = text.replace(',', '.').trim();
      const price = Number(normalized);
      return Number.isFinite(price) ? price : null;
    }

    function classifyPriceType(node) {
      const label = (node.getAttribute('aria-label') || node.className || '').toLowerCase();
      if (label.includes('back')) return 'back';
      if (label.includes('lay')) return 'lay';

      const bgColor = window.getComputedStyle(node).backgroundColor || '';
      if (/rgb\((?:0,\s*\d+,\s*\d+|\d+,\s*\d+,\s*255)\)/.test(bgColor) || bgColor.includes('blue')) {
        return 'back';
      }
      if (/rgb\((?:255,\s*\d+,\s*\d+|\d+,\s*0,\s*\d+)\)/.test(bgColor) || bgColor.includes('pink') || bgColor.includes('red')) {
        return 'lay';
      }

      const parentLabel = node.closest('[aria-label], [class*="back"], [class*="lay"]');
      if (parentLabel && parentLabel !== node) {
        return classifyPriceType(parentLabel);
      }

      return null;
    }

    function getRunnerName(row) {
      const text = Array.from(row.querySelectorAll('span, div, button, p, h1, h2, h3'))
        .map((el) => el.textContent.trim())
        .filter((value) => value && !/^\d+(?:[.,]\d+)?$/.test(value));

      return text.find((value) => /^(Under|Over)\b/i.test(value)) || text[0] || null;
    }

    const selections = [];
    const rows = Array.from(document.querySelectorAll('div, section, article, tr'));

    rows.forEach((row) => {
      const runnerName = getRunnerName(row);
      if (!runnerName || !/^(Under|Over)\b/i.test(runnerName)) return;

      const priceCells = Array.from(row.querySelectorAll('button, span, div'))
        .map((cell) => ({ cell, value: parsePriceValue(cell.textContent) }))
        .filter((item) => item.value !== null);

      let back = null;
      let lay = null;

      priceCells.forEach(({ cell, value }) => {
        const type = classifyPriceType(cell);
        if (type === 'back' && back === null) back = value;
        if (type === 'lay' && lay === null) lay = value;
      });

      if (back !== null || lay !== null) {
        selections.push({ name: runnerName.replace(/\s+/g, ' ').trim(), back, lay });
      }
    });

    return selections;
  });

  if (!marketResults || marketResults.length === 0) {
    console.log('Nessun Under/Over trovato o nessuna quota Back/Lay identificata.');
  } else {
    marketResults.forEach(({ name, back, lay }) => {
      const backText = back !== null ? back : 'n/a';
      const layText = lay !== null ? lay : 'n/a';
      console.log(`${name}: back ${backText} lay ${layText}`);
    });
  }

  await browser.close();
})();
