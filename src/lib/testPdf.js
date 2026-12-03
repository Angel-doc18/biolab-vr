// A teacher's test paper and its marking guide as PDFs: black on white, Times,
// a boxed header (school, subject, class, term, sequence, duration), ready to
// print with no further formatting. Phones share the file; the web downloads it.
import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { loadHtml2pdf } from './studyPdf';
import { CSS } from './testPaperHtml';

export { durationText, gceGuideHtml, gcePaperHtml, guideHtml, testHtml } from './testPaperHtml';

const fileName = (title) => `${String(title || 'Test').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Test'}.pdf`;

// Saves (web) or shares (phone) the PDF of the given page.
export async function savePdf(html, title) {
  if (Platform.OS === 'web') {
    const html2pdf = await loadHtml2pdf();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const css = CSS.replace(/@page\{[^}]*\}/, '').replace(/(^|\})\s*body\{/g, '$1.k8test{');
    await html2pdf()
      .set({
        margin: [15, 15, 17, 15],
        filename: fileName(title),
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, backgroundColor: '#ffffff' },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['.q', '.guide', '.head', 'tr'] },
      })
      .from(`<div class="k8test"><style>${css}.k8test{width:100%;background:#fff}</style>${doc.body.innerHTML}</div>`, 'string')
      .save();
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  let file = uri;
  try {
    const { File, Paths } = require('expo-file-system');
    const from = new File(uri);
    const to = new File(Paths.cache, fileName(title));
    if (to.exists) to.delete();
    from.move(to);
    file = from.uri;
  } catch {
    // keep the printed file's own name
  }
  if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: title });
}
