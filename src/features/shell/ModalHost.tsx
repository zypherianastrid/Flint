import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Modal, NumberField, TextField } from '../../ui';
import type { CommandPaletteItem } from '../../ui/CommandPalette/CommandPalette';

const CommandPalette = lazy(() =>
  import('../../ui/CommandPalette/CommandPalette').then((m) => ({ default: m.CommandPalette })),
);

export type FsModalState = {
  kind: 'new_file' | 'new_folder' | 'rename';
  basePath: string;
  value: string;
} | null;

export interface ExtHostWebviewModalState {
  id: string;
  viewType: string;
  title: string;
  html: string;
}

export interface ModalHostProps {
  gotoOpen: boolean;
  gotoLineNum: number;
  onGotoLineNumChange: (val: number) => void;
  onCloseGoto: () => void;
  onSubmitGoto: () => void;

  fsModal: FsModalState;
  onFsModalChange: (val: FsModalState) => void;
  onSubmitFsModal: () => void;

  confirmReplaceOpen: boolean;
  replaceQuery: string;
  replaceText: string;
  replaceScopeLabel: string;
  isReplacing: boolean;
  onCloseConfirmReplace: () => void;
  onSubmitReplace: () => void;

  pendingCloseTitle: string | null;
  onCancelPendingClose: () => void;
  onDiscardPendingClose: () => void;
  onSavePendingClose: () => void;

  emmetWrapOpen: boolean;
  emmetWrapAbbr: string;
  onEmmetWrapAbbrChange: (val: string) => void;
  onCloseEmmetWrap: () => void;
  onSubmitEmmetWrap: () => void;

  trustedPromptRoot: string | null;
  onTrustWorkspace: (root: string) => void;
  onDeclineTrust: () => void;

  extHostWebview: ExtHostWebviewModalState | null;
  onCloseExtHostWebview: () => void;

  quickOpenOpen: boolean;
  quickOpenItems: CommandPaletteItem[];
  onCloseQuickOpen: () => void;

  paletteOpen: boolean;
  paletteCommands: CommandPaletteItem[];
  recentCommandIds: string[];
  onClosePalette: () => void;
}

export function ModalHost(props: ModalHostProps) {
  const { t } = useTranslation();

  return (
    <>
      {props.paletteOpen ? (
        <Suspense fallback={null}>
          <CommandPalette
            isOpen={props.paletteOpen}
            onClose={props.onClosePalette}
            items={props.paletteCommands}
            recentIds={props.recentCommandIds}
            placeholder={t('palette.placeholder')}
            footerHints={{
              nav: t('palette.navHint'),
              run: t('palette.runHint'),
              close: t('palette.closeHint'),
            }}
          />
        </Suspense>
      ) : null}

      {props.quickOpenOpen ? (
        <Suspense fallback={null}>
          <CommandPalette
            isOpen={props.quickOpenOpen}
            onClose={props.onCloseQuickOpen}
            items={props.quickOpenItems}
            ariaLabel="Quick Open File"
            placeholder={t('palette.quickOpenPlaceholder')}
            emptyMessage={t('palette.quickOpenEmpty')}
            footerHints={{
              nav: t('palette.navHint'),
              run: t('palette.openHint'),
              close: t('palette.closeHint'),
            }}
          />
        </Suspense>
      ) : null}

      <Modal
        isOpen={props.emmetWrapOpen}
        onClose={props.onCloseEmmetWrap}
        title={t('modals.emmetWrapTitle')}
        width={380}
        footer={
          <>
            <Button onPress={props.onCloseEmmetWrap}>{t('modals.cancel')}</Button>
            <Button
              variant="primary"
              isDisabled={!props.emmetWrapAbbr.trim()}
              onPress={props.onSubmitEmmetWrap}
            >
              {t('modals.wrap')}
            </Button>
          </>
        }
      >
        <TextField
          label={t('modals.emmetAbbrLabel')}
          placeholder="div.card>p"
          autoFocus
          value={props.emmetWrapAbbr}
          onChange={props.onEmmetWrapAbbrChange}
          onEnter={() => {
            if (props.emmetWrapAbbr.trim()) props.onSubmitEmmetWrap();
          }}
        />
      </Modal>

      <Modal
        isOpen={props.gotoOpen}
        onClose={props.onCloseGoto}
        title={t('modals.gotoLineTitle')}
        width={340}
        footer={
          <>
            <Button onPress={props.onCloseGoto}>{t('modals.cancel')}</Button>
            <Button variant="primary" onPress={props.onSubmitGoto}>
              {t('modals.jump')}
            </Button>
          </>
        }
      >
        <NumberField
          label={t('modals.lineNumber')}
          value={props.gotoLineNum}
          min={1}
          autoFocus
          onChange={props.onGotoLineNumChange}
          onEnter={props.onSubmitGoto}
        />
      </Modal>

      <Modal
        isOpen={Boolean(props.pendingCloseTitle)}
        onClose={props.onCancelPendingClose}
        title={props.pendingCloseTitle ? t('modals.saveChangesTitle', { title: props.pendingCloseTitle }) : ''}
        footer={
          <>
            <Button onPress={props.onDiscardPendingClose}>{t('modals.dontSave')}</Button>
            <Button onPress={props.onCancelPendingClose}>{t('modals.cancel')}</Button>
            <Button variant="primary" onPress={props.onSavePendingClose}>
              {t('modals.save')}
            </Button>
          </>
        }
      >
        {t('modals.saveChangesBody')}
      </Modal>

      <Modal
        isOpen={Boolean(props.fsModal)}
        onClose={() => props.onFsModalChange(null)}
        title={
          props.fsModal?.kind === 'new_file'
            ? t('modals.newFileTitle')
            : props.fsModal?.kind === 'new_folder'
              ? t('modals.newFolderTitle')
              : t('modals.renameTitle')
        }
        width={380}
        footer={
          <>
            <Button onPress={() => props.onFsModalChange(null)}>{t('modals.cancel')}</Button>
            <Button
              variant="primary"
              isDisabled={!props.fsModal?.value.trim()}
              onPress={props.onSubmitFsModal}
            >
              {t('modals.confirm')}
            </Button>
          </>
        }
      >
        {props.fsModal ? (
          <TextField
            label={t('modals.nameLabel')}
            placeholder="example.ts"
            autoFocus
            value={props.fsModal.value}
            onChange={(val) =>
              props.onFsModalChange(props.fsModal ? { ...props.fsModal, value: val } : null)
            }
            onEnter={props.onSubmitFsModal}
          />
        ) : null}
      </Modal>

      <Modal
        isOpen={props.confirmReplaceOpen}
        onClose={() => {
          if (!props.isReplacing) props.onCloseConfirmReplace();
        }}
        title={t('modals.replaceTitle')}
        width={420}
        footer={
          <>
            <Button isDisabled={props.isReplacing} onPress={props.onCloseConfirmReplace}>
              {t('modals.cancel')}
            </Button>
            <Button
              variant="danger"
              isLoading={props.isReplacing}
              onPress={props.onSubmitReplace}
            >
              {t('modals.replaceAll')}
            </Button>
          </>
        }
      >
        Replace all matches of &ldquo;{props.replaceQuery}&rdquo; with &ldquo;
        {props.replaceText || '<empty>'}&rdquo; in {props.replaceScopeLabel}?
      </Modal>

      <Modal
        isOpen={Boolean(props.trustedPromptRoot)}
        onClose={props.onDeclineTrust}
        title="Trust Workspace Folder?"
        width={460}
        footer={
          <>
            <Button onPress={props.onDeclineTrust}>Restricted Mode</Button>
            <Button
              variant="primary"
              onPress={() => props.trustedPromptRoot && props.onTrustWorkspace(props.trustedPromptRoot)}
            >
              Trust Folder &amp; Enable Extension Host
            </Button>
          </>
        }
      >
        <p style={{ margin: 0, color: 'var(--tx-sec)', fontSize: 'var(--text-base)', lineHeight: 1.55 }}>
          Do you trust files inside <strong>{props.trustedPromptRoot}</strong>? Untrusted
          workspaces remain in Restricted Mode with Node.js Extension Host activation paused.
        </p>
      </Modal>

      <Modal
        isOpen={props.extHostWebview !== null}
        onClose={props.onCloseExtHostWebview}
        title={props.extHostWebview?.title ?? 'VS Code Extension Webview'}
        width={680}
        footer={<Button onPress={props.onCloseExtHostWebview}>Close</Button>}
      >
        {props.extHostWebview ? (
          <iframe
            title={props.extHostWebview.title}
            sandbox="allow-scripts"
            srcDoc={props.extHostWebview.html}
            style={{
              width: '100%',
              height: 400,
              border: '1px solid var(--bd)',
              borderRadius: 'var(--r-md)',
              background: '#fff',
            }}
          />
        ) : null}
      </Modal>
    </>
  );
}
