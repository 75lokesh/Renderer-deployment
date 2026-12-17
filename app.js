const notes = document.querySelector('#notes');
const contents = document.querySelector('#contents');
const errorBox = document.querySelector('#error');
let currentNotes = null;
let imageFiles = [];
const chapterPicker = document.querySelector('#chapter-picker');
const chapterPickerLabel = document.querySelector('#chapter-picker-label');
const libraryPicker = document.querySelector('#library-picker');

libraryPicker.addEventListener('change', async () => {
  try {
    const response = libraryPicker.value === 'mathematics' ? await fetch('maths_verified_inline_svg.json') : null;
    if (response && !response.ok) throw new Error('Could not load mathematics notes.');
    openNotes(response ? await response.json() : window.ELECTROCHEMISTRY_NOTES);
    window.scrollTo({top: 0});
  } catch (error) {
    errorBox.textContent = `Could not load notes: ${error.message}`;
    errorBox.hidden = false;
  }
});

function openNotes(data) {
  if (!Array.isArray(data?.chapters)) {
    render(data);
    chapterPickerLabel.hidden = true;
    currentNotes = data;
    return;
  }
  if (!data.chapters.length || data.chapters.some(chapter => !chapter || !Array.isArray(chapter.topics))) {
    throw new Error('Each chapter needs a topics array.');
  }
  render(data.chapters[0]);
  chapterPicker.replaceChildren();
  data.chapters.forEach((chapter, index) => {
    const option = element('option', '', chapter.chapter_heading?.title || chapter.metadata?.chapter_name || `Chapter ${index + 1}`);
    option.value = String(index);
    chapterPicker.append(option);
  });
  chapterPickerLabel.hidden = data.chapters.length < 2;
  currentNotes = data.chapters[0];
  chapterPicker.onchange = () => {
    currentNotes = data.chapters[Number(chapterPicker.value)];
    render(currentNotes);
    window.scrollTo({top: 0});
  };
}

function imageForPath(path) {
  if (typeof path !== 'string') return null;
  const wanted = path.replace(/\\/g, '/').replace(/^\.\//, '');
  if (!wanted || wanted.startsWith('/') || /^[a-z]+:/i.test(wanted) || wanted.split('/').includes('..')) return null;
  const matches = imageFiles.filter(item => item.path === wanted || item.path.endsWith('/' + wanted));
  return matches.length === 1 ? matches[0].url : null;
}

function renderImages(parent, images, background) {
  if (!Array.isArray(images)) return;
  images.forEach(image => {
    if (!image || typeof image !== 'object') return;
    const figure = element('figure', 'diagram');
    if (background) figure.style.backgroundColor = background;
    const caption = image.caption || 'Diagram';
    const embedded = typeof image.src === 'string' && /^data:image\/(?:svg\+xml|png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+$/i.test(image.src) ? image.src : null;
    const svg = typeof image.svg === 'string' && /^\s*<svg[\s>]/i.test(image.svg)
      ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(image.svg) : null;
    const url = embedded || svg || imageForPath(image.path);
    if (url) {
      const img = element('img'); img.src = url; img.alt = caption; img.loading = 'lazy';
      img.addEventListener('error', () => { img.replaceWith(element('p', 'diagram-missing', 'Could not display this image.')); });
      figure.append(img);
    } else {
      figure.append(element('p', 'diagram-missing', image.path ? 'Image unavailable. Select the folder containing ' + image.path + '.' : 'Image unavailable or unsupported.'));
    }
    figure.append(element('figcaption', '', caption));
    parent.append(figure);
  });
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

// The source also uses backticks around plain-text maths such as e^(tan^-1 x).
function shorthandMath(value) {
  let result = value.replace(/\b(sin|cos|tan|sec|csc|cot|log|lim)\b/g, '\\$1')
    .replace(/∫/g, '\\int ')
    .replace(/\^(-\d+)/g, '^{$1}');
  // Keep a parenthesized exponent together, including nested parentheses.
  for (let i = 0; i < result.length - 1; i++) {
    if (result[i] !== '^' || result[i + 1] !== '(') continue;
    let depth = 0, end = i + 1;
    for (; end < result.length; end++) {
      if (result[end] === '(') depth++;
      if (result[end] === ')' && --depth === 0) break;
    }
    if (depth === 0 && end < result.length) {
      result = result.slice(0, i + 1) + '{' + result.slice(i + 1, end + 1) + '}' + result.slice(end + 1);
      i = end + 2;
    }
  }
  return result;
}

// Construct nodes rather than interpreting source text as HTML.
function richText(node, value) {
  String(value ?? '').split(/(\*\*[^*]+\*\*|`[^`\n]+`)/g).forEach(part => {
    if (part.startsWith('**') && part.endsWith('**')) node.append(element('strong', '', part.slice(2, -2)));
    else if (part.startsWith('`') && part.endsWith('`')) {
      const expression = part.slice(1, -1);
      const span = element('span', 'inline-shorthand');
      try {
        if (typeof katex === 'undefined') throw new Error('Math renderer unavailable');
        katex.render(shorthandMath(expression), span, {throwOnError: true, trust: false, strict: 'ignore'});
      } catch (_) { span.textContent = expression; }
      node.append(span);
    }
    else part.split(/(^[ \t]*[•·∙●](?=\s|$))/gm).forEach(piece => {
      const bullet = piece.match(/^([ \t]*)([•·∙●])$/);
      if (bullet) node.append(document.createTextNode(bullet[1]), element('span', 'inline-bullet', bullet[2]));
      else node.append(document.createTextNode(piece));
    });
  });
  return node;
}

function renderPoint(value) {
  const node = element('li');
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  const heading = text.match(/^([A-Z][A-Za-z0-9 ()\-/]{1,58}):(?=\s)/);
  if (heading) {
    node.append(element('strong', '', `${heading[1]}:`));
    richText(node, text.slice(heading[0].length));
  } else richText(node, text);
  return node;
}

function richParagraph(node, value) {
  String(value ?? '').split('\n').forEach((line, index) => {
    if (index) node.append(document.createTextNode('\n'));
    const label = line.match(/^(\s*)(Definition\s+\d+(?:\s*\([^)]+\))?\s*:)/i);
    if (label) {
      node.append(document.createTextNode(label[1]), element('strong', '', label[2]));
      richText(node, line.slice(label[0].length));
    } else richText(node, line);
  });
  return node;
}

function renderMath(node) {
  if (typeof renderMathInElement !== 'function') return;
  renderMathInElement(node, {
    delimiters: [
      {left: '$$', right: '$$', display: true},
      {left: '\\[', right: '\\]', display: true},
      {left: '\\(', right: '\\)', display: false},
      {left: '$', right: '$', display: false}
    ],
    throwOnError: false,
    trust: false,
    strict: 'warn'
  });
}

function renderBook(data) {
  if (!data.notes.length || data.notes.some(chapter => !chapter || !Array.isArray(chapter.note_sections))) {
    throw new Error('Each chapter needs a note_sections array.');
  }
  const title = data.pdf_name || 'Study Notes';
  const article = document.createDocumentFragment();
  const navigation = document.createDocumentFragment();
  const meta = element('div', 'paper-meta');
  meta.append(element('span', '', title.toUpperCase()), element('span', '', 'QUICK NOTES · REVISION'));
  article.append(meta);
  data.notes.forEach((chapter, index) => {
    const id = `chapter-${index + 1}`;
    const chapterName = chapter.topic || chapter.title || `Chapter ${index + 1}`;
    const link = element('a'); link.href = `#${id}`;
    link.append(element('span', '', String(index + 1).padStart(2, '0')), document.createTextNode(chapterName));
    navigation.append(link);
    const container = element('section', 'book-chapter'); container.id = id;
    const banner = element('div', 'banner');
    banner.append(element('div', 'banner-label', chapterName), element('h2', '', chapter.title || chapterName));
    container.append(banner);
    if (chapter.summary) container.append(richText(element('p', 'intro'), chapter.summary));
    const list = (parent, label, values) => {
      if (!Array.isArray(values) || !values.length) return;
      const box = element('div', 'formula-card');
      box.append(element('div', 'formula-label', label));
      const items = element('ul', 'notes-list');
      values.forEach(value => items.append(renderPoint(value)));
      box.append(items); parent.append(box);
    };
    chapter.note_sections.forEach((section, sectionIndex) => {
      const topic = element('section', 'topic');
      const heading = element('h3'); heading.append(element('span', '', String(sectionIndex + 1)), document.createTextNode(section.title || 'Untitled topic'));
      topic.append(heading);
      if (section.content) topic.append(richParagraph(element('p', 'concept'), section.content));
      if (section.image && typeof section.image === 'object') renderImages(topic, [section.image], '#ffffff');
      list(topic, 'KEY POINTS', section.key_points);
      list(topic, 'EXAMPLES', section.examples);
      list(topic, 'ANALOGIES', section.analogies);
      container.append(topic);
    });
    list(container, 'KEY CONCEPTS', chapter.key_concepts);
    list(container, 'CONNECTIONS TO PRIOR LEARNING', chapter.connections_to_prior_learning);
    const visuals = Array.isArray(chapter.visual_elements) ? chapter.visual_elements : [];
    const diagrams = visuals.filter(value => value && typeof value === 'object' && (value.svg || value.src || value.path));
    renderImages(container, diagrams, '#ffffff');
    list(container, 'VISUAL ELEMENTS', visuals.filter(value => !diagrams.includes(value)));
    list(container, 'PRACTICE SUGGESTIONS', chapter.practice_suggestions);
    list(container, 'SOURCE REFERENCES', chapter.source_references);
    article.append(container);
  });
  notes.replaceChildren(article); contents.replaceChildren(navigation);
  renderMath(notes);
  document.querySelector('#sidebar-title').textContent = title;
  document.querySelector('#topic-count').textContent = data.notes.length;
  document.title = `${title} · Quick Notes`;
  errorBox.hidden = true;
}

function render(data) {
  if (data && Array.isArray(data.notes)) return renderBook(data);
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
    if (topic.concept) section.append(richText(element('p', 'concept'), topic.concept));
    if (topic.example) section.append(element('p', 'concept', `Example: ${topic.example}`));
    if (topic.formulas?.length) {
      const card = element('div', 'formula-card');
      card.style.backgroundColor = color(design.formula_background, '#e5eefb');
      card.append(element('div', 'formula-label', 'KEY FORMULAS'));
      topic.formulas.forEach(formula => {
        if (!formula || typeof formula !== 'object') return;
        const item = element('div', 'formula-item');
        const expression = element('div', 'formula');
        const source = String(formula.latex || '').trim();
        if (source && typeof katex !== 'undefined') {
          const tex = source.replace(/^\$\$([\s\S]*)\$\$$/, '$1').replace(/^\$([\s\S]*)\$$/, '$1')
            .replace(/^\\\[([\s\S]*)\\\]$/, '$1').replace(/^\\\(([\s\S]*)\\\)$/, '$1');
          try { katex.render(tex, expression, {throwOnError: true, trust: false, strict: 'ignore'}); }
          catch (_) { expression.textContent = formula.plain_text || source; }
        } else {
          expression.textContent = formula.plain_text || source;
        }
        expression.style.color = color(design.formula_colors?.[formula.color], '#1756a3');
        item.append(expression);
        if (formula.description) item.append(element('div', 'formula-detail', formula.description));
        if (formula.condition) item.append(element('div', 'formula-detail', formula.condition));
        card.append(item);
      });
      section.append(card);
    }
    renderImages(section, topic.images, color(design.diagram_background, '#ffffff'));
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
  try { const data = JSON.parse(await file.text()); openNotes(data); window.scrollTo({top: 0, behavior: 'smooth'}); }
  catch (error) { errorBox.textContent = `Could not open this notes file: ${error.message}`; errorBox.hidden = false; }
  event.target.value = '';
});

document.querySelector('#image-folder-input').addEventListener('change', event => {
  const files = Array.from(event.target.files || []);
  if (!files.length) return;
  imageFiles.forEach(item => URL.revokeObjectURL(item.url));
  imageFiles = files.filter(file => /\.(svg|png|jpe?g|webp|gif)$/i.test(file.name)).map(file => ({
    path: (file.webkitRelativePath || file.name).replace(/\\/g, '/'),
    url: URL.createObjectURL(file)
  }));
  if (currentNotes) render(currentNotes);
  event.target.value = '';
});

try { render(window.ELECTROCHEMISTRY_NOTES); currentNotes = window.ELECTROCHEMISTRY_NOTES; }
catch (error) { errorBox.textContent = `Could not load notes: ${error.message}`; errorBox.hidden = false; }
