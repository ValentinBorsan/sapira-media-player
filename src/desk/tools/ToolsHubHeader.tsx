import { BookOpen, FileDiff, FileText, Image as ImageIcon, ShieldCheck, Wrench } from 'lucide-react';
import { tr, type SapiraLanguage } from '../../utils/i18n';

export type ToolsHubTab = 'tools' | 'compare' | 'images' | 'integrity';

interface ToolsHubHeaderProps {
  activeTab: ToolsHubTab;
  language: SapiraLanguage;
  onSelectTab: (tab: ToolsHubTab) => void;
  onOpenPdf: () => void;
  onOpenEpub: () => void;
}

export function ToolsHubHeader({
  activeTab,
  language,
  onSelectTab,
  onOpenPdf,
  onOpenEpub,
}: ToolsHubHeaderProps) {
  return (
    <div className="desk-tools-hub-bar" role="tablist" aria-label={tr(language, { ro: 'Module Unelte', it: 'Moduli Strumenti', en: 'Tools Modules' })}>
      <div className="desk-tools-hub-brand">
        <Wrench size={15} />
        <strong>{tr(language, { ro: 'Unelte', it: 'Strumenti', en: 'Tools' })}</strong>
      </div>
      <div className="desk-tools-hub-tabs">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'tools'}
          className={activeTab === 'tools' ? 'is-active' : ''}
          onClick={() => onSelectTab('tools')}
        >
          <Wrench size={13} />
          <span>{tr(language, { ro: 'Unelte PDF', it: 'Strumenti PDF', en: 'PDF Tools' })}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'compare'}
          className={activeTab === 'compare' ? 'is-active' : ''}
          onClick={() => onSelectTab('compare')}
        >
          <FileDiff size={13} />
          <span>{tr(language, { ro: 'Compară', it: 'Confronta', en: 'Compare' })}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'images'}
          className={activeTab === 'images' ? 'is-active' : ''}
          onClick={() => onSelectTab('images')}
        >
          <ImageIcon size={13} />
          <span>{tr(language, { ro: 'Convertor imagini', it: 'Converti immagini', en: 'Image converter' })}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'integrity'}
          className={activeTab === 'integrity' ? 'is-active' : ''}
          onClick={() => onSelectTab('integrity')}
        >
          <ShieldCheck size={13} />
          <span>{tr(language, { ro: 'Integritate SHA-256', it: 'Integrità SHA-256', en: 'SHA-256 Integrity' })}</span>
        </button>
      </div>
      <div className="desk-tools-hub-readers">
        <button
          type="button"
          className="sp-btn is-sm"
          onClick={onOpenPdf}
          title={tr(language, { ro: 'Deschide PDF în Cititor', en: 'Open PDF in Reader', it: 'Apri PDF nel Lettore' })}
        >
          <FileText size={13} />
          <span>PDF</span>
        </button>
        <button
          type="button"
          className="sp-btn is-sm"
          onClick={onOpenEpub}
          title={tr(language, { ro: 'Deschide EPUB în Cititor', en: 'Open EPUB in Reader', it: 'Apri EPUB nel Lettore' })}
        >
          <BookOpen size={13} />
          <span>EPUB</span>
        </button>
      </div>
    </div>
  );
}
