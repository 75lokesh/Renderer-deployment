"""Render quick-notes JSON as an A4 PDF. Usage: python render_notes.py input.json output.pdf"""
import json
import sys
from html import escape
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (BaseDocTemplate, Frame, KeepTogether, PageTemplate,
                                Paragraph, Spacer, Table, TableStyle)

ROOT = Path(__file__).resolve().parent
for name, filename in [('Kalam', 'Kalam-Regular.ttf'), ('KalamBold', 'Kalam-Bold.ttf'),
                       ('Math', 'NotoSansMath-Regular.ttf')]:
    pdfmetrics.registerFont(TTFont(name, str(ROOT / filename)))
# Windows' broadly populated Unicode font covers symbols absent from the reference's subset fonts.
fallback_path = Path('C:/Windows/Fonts/seguisym.ttf')
if fallback_path.exists():
    pdfmetrics.registerFont(TTFont('Symbols', str(fallback_path)))
else:
    pdfmetrics.registerFont(TTFont('Symbols', str(ROOT / 'NotoSansMath-Regular.ttf')))


def rich(value, font='Kalam'):
    """Preserve Unicode symbols even when the embedded reference font lacks a glyph."""
    widths = pdfmetrics.getFont(font).face.charWidths
    symbol_widths = pdfmetrics.getFont('Symbols').face.charWidths
    result = []
    for char in str(value or ''):
        s = escape(char)
        if ord(char) not in widths and ord(char) in symbol_widths:
            s = '<font name="Symbols">' + s + '</font>'
        result.append(s)
    return ''.join(result).replace('\n', '<br/>')


def main(source, destination):
    data = json.loads(Path(source).read_text(encoding='utf-8'))
    if not isinstance(data, dict):
        raise ValueError('The notes file must contain a JSON object.')
    is_book = isinstance(data.get('notes'), list)
    if is_book and (not data['notes'] or any(not isinstance(ch, dict) or not isinstance(ch.get('note_sections'), list) for ch in data['notes'])):
        raise ValueError('Each chapter needs a note_sections array.')
    if not is_book and not isinstance(data.get('topics'), list):
        raise ValueError('The file needs a topics or notes list.')
    design = data.get('design', {})
    c = lambda key, default: colors.HexColor(design.get(key, default))
    ink = c('text_color', '#2F2D38')
    teal = c('topic_number_color', '#087F83')
    blue = c('formula_background', '#E5EEFB')
    page_bg = c('page_background', '#FAF8F3')
    primary = c('primary_color', '#39D6CB')
    width, height = (210 * mm, 297 * mm)
    margin = 16 * mm
    content_width = width - 2 * margin
    styles = {
        'body': ParagraphStyle('body', fontName='Kalam', fontSize=10.5, leading=15.3, textColor=ink),
        'topic': ParagraphStyle('topic', fontName='KalamBold', fontSize=17, leading=22, textColor=ink, spaceAfter=5),
        'label': ParagraphStyle('label', fontName='KalamBold', fontSize=9, leading=13, textColor=c('formula_label_color', '#1756A3')),
        'formula': ParagraphStyle('formula', fontName='Kalam', fontSize=12.5, leading=17, textColor=c('formula_label_color', '#1756A3')),
        'detail': ParagraphStyle('detail', fontName='Kalam', fontSize=10, leading=14, textColor=ink),
        'bannerlabel': ParagraphStyle('bannerlabel', fontName='KalamBold', fontSize=9, leading=12, textColor=c('heading_color', '#103E43')),
        'title': ParagraphStyle('title', fontName='KalamBold', fontSize=24, leading=29, textColor=c('heading_color', '#103E43')),
    }
    doc = BaseDocTemplate(str(destination), pagesize=(width, height), leftMargin=margin,
                          rightMargin=margin, topMargin=14*mm, bottomMargin=19*mm,
                          title=data.get('pdf_name') or data.get('chapter_heading', {}).get('title', 'Quick Notes'))
    def background(canvas, document):
        canvas.saveState()
        canvas.setFillColor(page_bg)
        canvas.rect(0, 0, width, height, fill=1, stroke=0)
        canvas.setFont('KalamBold', 8)
        canvas.setFillColor(c('secondary_text_color', '#6E6A78'))
        canvas.drawString(margin, 10*mm, (data.get('pdf_name') or data.get('chapter_heading', {}).get('title', '')).upper())
        canvas.drawRightString(width-margin, 10*mm, str(document.page))
        canvas.restoreState()
    frame = Frame(margin, 19*mm, content_width, height-33*mm, leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
    doc.addPageTemplates(PageTemplate(id='notes', frames=[frame], onPage=background))
    def card(contents, color, padding=11):
        table = Table([[contents]], colWidths=[content_width])
        table.setStyle(TableStyle([('BACKGROUND', (0,0), (-1,-1), color),
            ('LEFTPADDING', (0,0), (-1,-1), padding), ('RIGHTPADDING', (0,0), (-1,-1), padding),
            ('TOPPADDING', (0,0), (-1,-1), 8), ('BOTTOMPADDING', (0,0), (-1,-1), 8),
            ('ROUNDEDCORNERS', [11,11,11,11])]))
        return table
    if is_book:
        story = []
        def clean(value):
            return str(value or '').replace('**', '')
        def add_list(label, values):
            if not isinstance(values, list) or not values:
                return
            story.append(Paragraph(rich(label, 'KalamBold'), styles['label']))
            for value in values:
                text = value if isinstance(value, str) else json.dumps(value, ensure_ascii=False)
                story.append(Paragraph('&#8226; ' + rich(clean(text)), styles['detail']))
                story.append(Spacer(1, 3))
            story.append(Spacer(1, 6))
        for chapter in data['notes']:
            name = chapter.get('topic') or chapter.get('title') or 'Chapter'
            story.extend([card([Paragraph(rich(name, 'KalamBold'), styles['bannerlabel']),
                                Paragraph(rich(chapter.get('title') or name, 'KalamBold'), styles['title'])], primary, 16), Spacer(1, 12)])
            if chapter.get('summary'):
                story.extend([Paragraph(rich(clean(chapter['summary'])), styles['body']), Spacer(1, 12)])
            for index, section in enumerate(chapter['note_sections'], 1):
                title = Paragraph(f'<font color="{teal.hexval()}">{index}</font>  {rich(section.get("title", "Untitled topic"), "KalamBold")}', styles['topic'])
                story.append(title)
                if section.get('content'):
                    story.extend([Paragraph(rich(clean(section['content'])), styles['body']), Spacer(1, 6)])
                for key, label in [('key_points', 'KEY POINTS'), ('examples', 'EXAMPLES'), ('analogies', 'ANALOGIES')]:
                    add_list(label, section.get(key))
                story.append(Spacer(1, 7))
            for key, label in [('key_concepts', 'KEY CONCEPTS'), ('connections_to_prior_learning', 'CONNECTIONS TO PRIOR LEARNING'), ('visual_elements', 'VISUAL ELEMENTS'), ('practice_suggestions', 'PRACTICE SUGGESTIONS'), ('source_references', 'SOURCE REFERENCES')]:
                add_list(label, chapter.get(key))
            story.append(Spacer(1, 18))
        doc.build(story)
        return
    heading = data.get('chapter_heading', {})
    story = [card([Paragraph(rich(heading.get('label', 'QUICK NOTES'), 'KalamBold'), styles['bannerlabel']),
                   Paragraph(rich(heading.get('title', ''), 'KalamBold'), styles['title'])], primary, 16), Spacer(1, 12)]
    if data.get('introduction'):
        story.extend([Paragraph(rich(data['introduction']), styles['body']), Spacer(1, 12)])
    formula_colors = design.get('formula_colors', {})
    for topic in data.get('topics', []):
        number = rich(topic.get('topic_number', ''), 'KalamBold')
        name = rich(topic.get('topic_name', ''), 'KalamBold')
        title = Paragraph(f'<font color="{teal.hexval()}">{number}</font>  {name}', styles['topic'])
        concept = Paragraph(rich(topic.get('concept', '')), styles['body'])
        story.append(KeepTogether([title, concept, Spacer(1, 6)]))
        formulas = topic.get('formulas') or []
        if formulas:
            # Individual cards can flow to the next page without splitting a formula from its description.
            for index, formula in enumerate(formulas):
                content = []
                if index == 0:
                    content.append(Paragraph('KEY FORMULAS', styles['label']))
                color = formula_colors.get(formula.get('color'), '#1756A3')
                content.append(Paragraph(f'<font color="{escape(color)}">{rich(formula.get("plain_text") or formula.get("latex", ""))}</font>', styles['formula']))
                if formula.get('description'):
                    content.append(Paragraph(rich(formula['description']), styles['detail']))
                if formula.get('condition'):
                    content.append(Paragraph(rich(formula['condition']), styles['detail']))
                story.extend([card(content, blue), Spacer(1, 5)])
        story.append(Spacer(1, 7))
    doc.build(story)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit('Usage: python render_notes.py input.json output.pdf')
    main(sys.argv[1], sys.argv[2])
