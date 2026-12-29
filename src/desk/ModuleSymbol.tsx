import type { SapiraInterfaceMode } from '../utils/i18n';
import pdfPure from './assets/module-icons/sapira-pdf-symbol-pure-128.webp';
import pdfClassic from './assets/module-icons/sapira-pdf-symbol-classic-128.webp';
import epubPure from './assets/module-icons/sapira-epub-symbol-pure-128.webp';
import epubClassic from './assets/module-icons/sapira-epub-symbol-classic-128.webp';
import documentsPure from './assets/module-icons/sapira-documents-symbol-pure-128.webp';
import documentsClassic from './assets/module-icons/sapira-documents-symbol-classic-128.webp';
import presentationsPure from './assets/module-icons/sapira-presentations-symbol-pure-128.webp';
import presentationsClassic from './assets/module-icons/sapira-presentations-symbol-classic-128.webp';
import sheetsPure from './assets/module-icons/sapira-sheets-symbol-pure-128.webp';
import sheetsClassic from './assets/module-icons/sapira-sheets-symbol-classic-128.webp';
import invoicePure from './assets/module-icons/sapira-invoice-symbol-pure-128.webp';
import invoiceClassic from './assets/module-icons/sapira-invoice-symbol-classic-128.webp';
import pdfToolsPure from './assets/module-icons/sapira-pdf-tools-symbol-pure-128.webp';
import pdfToolsClassic from './assets/module-icons/sapira-pdf-tools-symbol-classic-128.webp';
import comparePure from './assets/module-icons/sapira-compare-symbol-pure-128.webp';
import compareClassic from './assets/module-icons/sapira-compare-symbol-classic-128.webp';
import scanPure from './assets/module-icons/sapira-scan-symbol-pure-128.webp';
import scanClassic from './assets/module-icons/sapira-scan-symbol-classic-128.webp';
import printPure from './assets/module-icons/sapira-print-symbol-pure-128.webp';
import printClassic from './assets/module-icons/sapira-print-symbol-classic-128.webp';
import designPure from './assets/module-icons/sapira-design-symbol-pure-128.webp';
import designClassic from './assets/module-icons/sapira-design-symbol-classic-128.webp';

export type DeskModuleSymbolId = 'pdf' | 'epub' | 'documents' | 'presentations' | 'sheets' | 'invoice' | 'pdf-tools' | 'compare' | 'scan' | 'print' | 'design';

const symbols: Record<DeskModuleSymbolId, Record<SapiraInterfaceMode, string>> = {
  pdf: { pure: pdfPure, classic: pdfClassic },
  epub: { pure: epubPure, classic: epubClassic },
  documents: { pure: documentsPure, classic: documentsClassic },
  presentations: { pure: presentationsPure, classic: presentationsClassic },
  sheets: { pure: sheetsPure, classic: sheetsClassic },
  invoice: { pure: invoicePure, classic: invoiceClassic },
  'pdf-tools': { pure: pdfToolsPure, classic: pdfToolsClassic },
  compare: { pure: comparePure, classic: compareClassic },
  scan: { pure: scanPure, classic: scanClassic },
  print: { pure: printPure, classic: printClassic },
  design: { pure: designPure, classic: designClassic },
};

export function ModuleSymbol({ id, interfaceMode, size = 52 }: { id: DeskModuleSymbolId; interfaceMode: SapiraInterfaceMode; size?: number }) {
  const mode = interfaceMode === 'pure' ? 'pure' : 'classic';
  return <img
    className="desk-module-symbol"
    src={symbols[id][mode]}
    width={size}
    height={size}
    alt=""
    aria-hidden="true"
    draggable={false}
    decoding="async"
  />;
}
