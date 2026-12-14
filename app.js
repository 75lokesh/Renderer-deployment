const notes = document.querySelector('#notes');
const contents = document.querySelector('#contents');
const errorBox = document.querySelector('#error');

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function render(data) {
  if (!data || typeof data !== 'object' || !Array.isArray(data.topics)) throw new Error('This file needs a topics array.');
  if (data.topics.some(topic => !topic || typeof topic !== 'object' || (topic.formulas != null && !Array.isArray(topic.formulas)))) throw new Error('Each topic must be an object with a formulas array.');
  const title = data.chapter_heading?.title || data.metadata?.chapter_name || 'Quick Notes';
  const design = data.design || {};
  const color = (value, fallback) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  const article = document.createDocumentFragment();
  const navigation = document.createDocumentFragment();
  const meta = element('div', 'paper-meta');
  meta.append(element('span', '', (data.metadata?.subject || 'STUDY NOTES').toUpperCase()), element('span', '', 'QUICK NOTES · REVISION'));
  article.append(meta);
  const banner = element('div', 'banner');
  banner.style.backgroundColor = color(design.primary_color, '#39d6cb');
  banner.append(element('div', 'banner-label', data.chapter_heading?.label || 'QUICK NOTES'), element('h2', '', title));
  article.append(banner);
  if (data.introduction) article.append(element('p', 'intro', data.introduction));
  data.topics.forEach((topic, index) => {
    const id = `topic-${index + 1}`;
    const number = String(topic.topic_number || index + 1);
    const name = topic.topic_name || 'Untitled topic';
    const link = element('a'); link.href = `#${id}`;
    link.append(element('span', '', number.padStart(2, '0')), document.createTextNode(name)); navigation.append(link);
    const section = element('section', 'topic'); section.id = id;
    const heading = element('h3'); heading.append(element('span', '', number), document.createTextNode(name)); section.append(heading);
    if (topic.concept) section.append(element('p', 'concept', topic.concept));
    if (topic.formulas?.length) {
      const card = element('div', 'formula-card');
      card.style.backgroundColor = color(design.formula_background, '#e5eefb');
      card.append(element('div', 'formula-label', 'KEY FORMULAS'));
      topic.formulas.forEach(formula => {
        if (!formula || typeof formula !== 'object') return;
        const item = element('div', 'formula-item');
        const expression = element('div', 'formula', formula.plain_text || formula.latex || '');
        expression.style.color = color(design.formula_colors?.[formula.color], '#1756a3');
        item.append(expression);
        if (formula.description) item.append(element('div', 'formula-detail', formula.description));
        if (formula.condition) item.append(element('div', 'formula-detail', formula.condition));
        card.append(item);
      });
      section.append(card);
    }
    article.append(section);
  });
  notes.replaceChildren(article); contents.replaceChildren(navigation);
  document.querySelector('#sidebar-title').textContent = title;
  document.querySelector('#topic-count').textContent = data.topics.length;
  document.title = `${title} · Quick Notes`;
  errorBox.hidden = true;
}

document.querySelector('#file-input').addEventListener('change', async event => {
  const file = event.target.files[0];
  if (!file) return;
  try { render(JSON.parse(await file.text())); window.scrollTo({top: 0, behavior: 'smooth'}); }
  catch (error) { errorBox.textContent = `Could not open this notes file: ${error.message}`; errorBox.hidden = false; }
  event.target.value = '';
});

try { render(window.ELECTROCHEMISTRY_NOTES); }
catch (error) { errorBox.textContent = `Could not load notes: ${error.message}`; errorBox.hidden = false; }
