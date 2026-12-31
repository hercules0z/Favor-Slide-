// Makes samples/Network security basics.pdf, for trying the app and for the tests.
import { writeFile } from 'node:fs/promises';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const SLIDES = [
  ['Network security basics', 'CSE 102'],
  ['What are we protecting?', 'Data', 'Devices', 'People'],
  ['Threats on a campus network', 'Fake login pages', 'Shared passwords', 'Infected flash drives'],
  ['Firewalls', 'Check traffic going in and out', 'Follow the rules you write', 'Block what the rules do not allow'],
  ['Passwords that hold up', 'Long beats complicated', 'One password for each account', 'Turn on two-step sign-in'],
  ['Questions?', 'Next class: wireless security'],
];

const pdf = await PDFDocument.create();
const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
const plain = await pdf.embedFont(StandardFonts.Helvetica);
const navy = rgb(0x14 / 255, 0x26 / 255, 0x4a / 255);

for (const [title, ...points] of SLIDES) {
  const page = pdf.addPage([1280, 720]);
  page.drawText(title, { x: 80, y: 540, size: 72, font: bold, color: navy });
  points.forEach((point, i) =>
    page.drawText(point, { x: 80, y: 420 - i * 64, size: 36, font: plain, color: navy }),
  );
}

await writeFile(new URL('../samples/Network security basics.pdf', import.meta.url), await pdf.save());
