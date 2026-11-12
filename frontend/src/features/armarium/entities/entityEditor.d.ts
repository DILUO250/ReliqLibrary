import type {
  AnomalyLevel,
  AnomalyReport,
  AnomalyStatus,
  AnomalySubLevel,
  SpaceStatus,
  SpaceSubLevel,
} from '@rtl/shared'

export interface EditorParagraph {
  _id: string
  html: string
}

export interface EditorFigure {
  caption: string
  url: string
}

export type EditorReport = Omit<AnomalyReport, 'warnings' | 'description' | 'containment' | 'appendices' | 'files' | 'attachments' | 'figures'> & {
  warnings: Array<{ sl: number; anchor: string }>
  description: EditorParagraph[]
  containment: EditorParagraph[]
  appendices: Array<{ source: string; body: EditorParagraph[] }>
  files: Array<{ source: string; quoted: boolean; body: EditorParagraph[] }>
  attachments: Array<{ body: EditorParagraph[] }>
  figures: EditorFigure[]
  entry?: EditorParagraph[]
  exit?: EditorParagraph[]
  phenomena?: Array<{ name: string; desc: string }>
  entityDistribution?: Array<{ code: string; name: string; desc: string }>
}

export interface EditorDocument<
  SubLevel extends string = AnomalySubLevel,
  Status extends string = AnomalyStatus,
> {
  id: number | null
  meta: {
    code: string
    name: string
    level: AnomalyLevel
    subLevel: SubLevel
    status: Status
  }
  report: EditorReport
  _removedUrls: string[]
}

export type SpaceEditorDocument = EditorDocument<SpaceSubLevel, SpaceStatus>

export interface EditorFloor {
  id: number
  label: string
}

export interface EditorSaveResult<D extends EditorDocument<string, string> = EditorDocument> {
  id: number
  document: D
  /** 新建首次保存后，把本地草稿从临时键迁到正式档案 ID。 */
  storageKey: string
}

export interface EntityEditorOptions<D extends EditorDocument<string, string> = EditorDocument> {
  kind?: 'anomaly' | 'space'
  storageKey: string
  initialDocument: D
  floors: EditorFloor[]
  onDirty?: (dirty: boolean) => void
  onToast?: (message: string) => void
  onSave: (document: D) => Promise<EditorSaveResult<D>>
  onExport: (document: D) => Promise<EditorSaveResult<D>>
  onPrint?: (document: D) => void
  onDelete?: (id: number | null) => Promise<void> | void
}

export interface EntityEditorHandle<D extends EditorDocument<string, string> = EditorDocument> {
  getDocument: () => D
  replaceDocument: (document: D) => void
  destroy: () => void
}

export function mountEntityEditor<D extends EditorDocument<string, string>>(
  root: HTMLElement,
  options: EntityEditorOptions<D>,
): EntityEditorHandle<D>
