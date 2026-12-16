"""Desktop interface for the quick notes PDF renderer."""
import json
import os
import subprocess
import sys
import tkinter as tk
from pathlib import Path
from tkinter import filedialog, messagebox

from render_notes import main as render_pdf

ROOT = Path(__file__).resolve().parent
BG = '#f6f5f0'
INK = '#163e41'
MUTED = '#687775'
TEAL = '#087f83'


class NotesApp(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title('Quick Notes Studio')
        self.geometry('820x720')
        self.minsize(680, 650)
        self.configure(bg=BG)
        self.source = tk.StringVar(value=str(ROOT / 'electrochemistry_single_heading.json'))
        self.output = tk.StringVar(value=str(ROOT / 'electrochemistry_quick_notes.pdf'))
        self.status = tk.StringVar(value='Ready to create your notes.')
        self.summary = tk.StringVar(value='Choose a JSON file to see its details.')
        self.create_ui()
        self.inspect_source()

    def label(self, parent, text, **kwargs):
        return tk.Label(parent, text=text, bg=kwargs.pop('bg', BG), fg=kwargs.pop('fg', INK),
                        font=kwargs.pop('font', ('Segoe UI', 10)), **kwargs)

    def button(self, parent, text, command, primary=False):
        return tk.Button(parent, text=text, command=command, relief='flat', cursor='hand2',
                         bg=TEAL if primary else '#e8efec', fg='white' if primary else INK,
                         activebackground='#086f72' if primary else '#dce9e4',
                         activeforeground='white' if primary else INK,
                         font=('Segoe UI', 10, 'bold'), padx=17, pady=8, bd=0)

    def create_ui(self):
        outer = tk.Frame(self, bg=BG, padx=38, pady=26)
        outer.pack(fill='both', expand=True)
        self.label(outer, 'QUICK NOTES STUDIO', fg=TEAL, font=('Segoe UI', 9, 'bold')).pack(anchor='w')
        self.label(outer, 'Your notes, beautifully rendered.', font=('Segoe UI', 24, 'bold')).pack(anchor='w', pady=(5, 1))
        self.label(outer, 'Turn a chapter JSON file into a ready-to-share PDF.', fg=MUTED).pack(anchor='w')

        banner = tk.Frame(outer, bg='#39d6cb', padx=22, pady=14)
        banner.pack(fill='x', pady=(22, 20))
        self.label(banner, 'THE QUICK NOTES STYLE', bg='#39d6cb', font=('Segoe UI', 9, 'bold')).pack(anchor='w')
        self.label(banner, 'A little more clarity for every chapter.', bg='#39d6cb',
                   font=('Segoe UI', 15, 'bold')).pack(anchor='w', pady=(2, 0))

        self.path_row(outer, '01   NOTES FILE', self.source, self.choose_source)
        self.label(outer, textvariable=self.summary, fg=MUTED, anchor='w', justify='left',
                   wraplength=700).pack(fill='x', pady=(1, 14))
        self.path_row(outer, '02   SAVE PDF AS', self.output, self.choose_output)

        actions = tk.Frame(outer, bg=BG)
        actions.pack(fill='x', pady=(24, 10))
        self.button(actions, 'Generate PDF  →', self.generate, primary=True).pack(side='left')
        self.button(actions, 'Open PDF', self.open_pdf).pack(side='left', padx=(10, 0))
        self.label(outer, textvariable=self.status, fg=TEAL, anchor='w', wraplength=700,
                   justify='left').pack(fill='x', pady=(6, 0))
        self.label(outer, 'A4 pages  •  Automatic pagination  •  Handwritten style', fg=MUTED,
                   font=('Segoe UI', 9)).pack(side='bottom', anchor='w', pady=(15, 0))

    def path_row(self, parent, title, variable, callback):
        self.label(parent, title, fg=TEAL, font=('Segoe UI', 9, 'bold')).pack(anchor='w', pady=(0, 6))
        row = tk.Frame(parent, bg='white', highlightbackground='#dde5df', highlightthickness=1)
        row.pack(fill='x', pady=(0, 7))
        entry = tk.Entry(row, textvariable=variable, relief='flat', bg='white', fg=INK,
                         font=('Segoe UI', 10), insertbackground=TEAL)
        entry.pack(side='left', fill='x', expand=True, padx=12, pady=13)
        self.button(row, 'Browse', callback).pack(side='right', padx=5, pady=5)
        if variable is self.source:
            entry.bind('<FocusOut>', lambda event: self.inspect_source())

    def choose_source(self):
        path = filedialog.askopenfilename(title='Choose notes JSON', filetypes=[('JSON files', '*.json'), ('All files', '*.*')])
        if path:
            self.source.set(path)
            self.output.set(str(Path(path).with_name(Path(path).stem + '_notes.pdf')))
            self.inspect_source()

    def choose_output(self):
        path = filedialog.asksaveasfilename(title='Save notes PDF', defaultextension='.pdf',
                                            filetypes=[('PDF files', '*.pdf')],
                                            initialfile=Path(self.output.get()).name)
        if path:
            self.output.set(path)

    def inspect_source(self):
        try:
            with open(self.source.get(), encoding='utf-8') as file:
                data = json.load(file)
            if isinstance(data.get('notes'), list):
                chapters = data['notes']
                if not chapters or any(not isinstance(ch, dict) or not isinstance(ch.get('note_sections'), list) for ch in chapters):
                    raise ValueError('Each chapter needs a note_sections list.')
                count = sum(len(ch['note_sections']) for ch in chapters)
                self.summary.set(f"{data.get('pdf_name') or 'Study notes'}   •   {len(chapters)} chapters   •   {count} sections")
                return True
            topics = data.get('topics')
            if not isinstance(topics, list):
                raise ValueError('The file needs a topics list.')
            title = data.get('chapter_heading', {}).get('title') or 'Untitled chapter'
            formula_count = sum(len(topic.get('formulas') or []) for topic in topics)
            self.summary.set(f'{title}   •   {len(topics)} topics   •   {formula_count} formulas')
            return True
        except (OSError, ValueError, TypeError, AttributeError) as error:
            self.summary.set(f'Could not read notes: {error}')
            return False

    def generate(self):
        if not self.inspect_source():
            messagebox.showerror('Check your notes file', self.summary.get(), parent=self)
            return
        output = self.output.get().strip()
        if not output or Path(output).suffix.lower() != '.pdf':
            messagebox.showerror('Choose a PDF file', 'Choose an output path ending in .pdf.', parent=self)
            return
        if Path(output).resolve() == Path(self.source.get()).resolve():
            messagebox.showerror('Choose another output', 'The PDF cannot replace your notes JSON.', parent=self)
            return
        if Path(output).exists() and not messagebox.askyesno('Replace PDF?',
                'A file already exists at this location. Replace it?', parent=self):
            return
        try:
            self.status.set('Creating your PDF…')
            self.update_idletasks()
            render_pdf(self.source.get(), output)
        except Exception as error:
            self.status.set('Could not create the PDF.')
            messagebox.showerror('Could not create PDF', str(error), parent=self)
            return
        self.status.set(f'Your PDF is ready: {output}')

    def open_pdf(self):
        path = Path(self.output.get())
        if not path.is_file():
            messagebox.showinfo('No PDF yet', 'Generate a PDF first, or choose an existing PDF.', parent=self)
            return
        try:
            if sys.platform == 'win32':
                os.startfile(path)
            elif sys.platform == 'darwin':
                subprocess.Popen(['open', str(path)])
            else:
                subprocess.Popen(['xdg-open', str(path)])
        except OSError as error:
            messagebox.showerror('Could not open PDF', str(error), parent=self)


if __name__ == '__main__':
    NotesApp().mainloop()
