import { Button, Icon } from '../../ui';
import { formatBytes } from './formatUtils';
import styles from './BinaryInterstitial.module.css';

export interface BinaryInterstitialProps {
  title: string;
  filePath: string | null;
  sizeBytes: number;
  onOpenHex: () => void;
  onOpenAsText: () => void;
}

/**
 * Safety guard displayed instead of loading raw binary/executable files into CodeMirror.
 */
export function BinaryInterstitial({
  title,
  filePath,
  sizeBytes,
  onOpenHex,
  onOpenAsText,
}: BinaryInterstitialProps) {
  return (
    <section className={styles.wrap} data-testid="binary-interstitial" aria-label="Binary file guard">
      <div className={styles.card}>
        <div className={styles.headerRow}>
          <span className={styles.iconBox}>
            <Icon name="cpu" size={18} />
          </span>
          <div>
            <h2 className={styles.title}>{title}</h2>
            <p className={styles.meta}>
              Binary or executable payload · {formatBytes(sizeBytes)}
              {filePath ? ` · ${filePath}` : ''}
            </p>
          </div>
        </div>
        <p className={styles.desc}>
          Flint blocked decoding this file directly in the text editor because it contains binary magic
          bytes or NUL markers. Open it safely in the Hex Data Inspector to inspect raw bytes and multi-endian values.
        </p>
        <div className={styles.actions}>
          <Button variant="primary" leftIcon="cpu" onPress={onOpenHex}>
            Open in Hex Inspector
          </Button>
          <Button variant="default" leftIcon="file" onPress={onOpenAsText}>
            Open Anyway as Text
          </Button>
        </div>
      </div>
    </section>
  );
}
