import { Directory, File, Paths } from 'expo-file-system';

/** Папка постоянного хранения подготовленных изображений. */
const imagesDirectory = new Directory(Paths.document, 'images');

/** Результат сохранения файла в постоянное хранилище. */
export interface SavedFileInfo {
  /** URI файла в постоянном хранилище. */
  uri: string;
  /** Размер файла в байтах. */
  sizeBytes: number;
}

/** Половина split-кадра анимации: верх или низ. */
export type FrameHalf = 'top' | 'bottom';

/**
 * Сервис локального файлового хранилища. Единственное место в приложении,
 * которое работает с файловой системой напрямую.
 *
 * @example
 * const saved = await fileStorageService.saveImage('file:///cache/tmp.jpg', 'a1b2.jpg');
 * const bytes = await fileStorageService.readImageBytes(saved.uri);
 * fileStorageService.deleteImage(saved.uri);
 */
export const fileStorageService = {
  /**
   * Копирует файл (обычно из кэша обработчика изображений) в постоянную папку приложения.
   * @param sourceUri URI исходного файла.
   * @param fileName Имя итогового файла, например `${id}.jpg`.
   */
  async saveImage(sourceUri: string, fileName: string): Promise<SavedFileInfo> {
    if (!imagesDirectory.exists) {
      imagesDirectory.create({ intermediates: true });
    }
    const destination = new File(imagesDirectory, fileName);
    await new File(sourceUri).copy(destination);
    return { uri: destination.uri, sizeBytes: destination.size };
  },

  /**
   * Читает файл изображения как массив байт (для отправки на устройство).
   * @param uri URI файла в хранилище.
   */
  async readImageBytes(uri: string): Promise<Uint8Array> {
    const file = new File(uri);
    if (!file.exists) {
      throw new Error(`Файл изображения не найден: ${uri}`);
    }
    return file.bytes();
  },

  /**
   * Удаляет файл изображения. Отсутствующий файл не считается ошибкой.
   * @param uri URI файла в хранилище.
   */
  deleteImage(uri: string): void {
    const file = new File(uri);
    if (file.exists) {
      file.delete();
    }
  },

  /**
   * Имя файла кадра анимации по индексу. Без `half` — `frame_007.jpg`;
   * для split-половины — `frame_007_top.jpg` / `frame_007_bot.jpg`.
   */
  frameFileName(index: number, half?: FrameHalf): string {
    const base = `frame_${String(index).padStart(3, '0')}`;
    if (!half) return `${base}.jpg`;
    return `${base}_${half === 'top' ? 'top' : 'bot'}.jpg`;
  },

  /**
   * Сохраняет один кадр анимации в постоянную папку `images/anim_<animId>/`.
   * @param sourceUri URI подготовленного кадра (из кэша).
   * @param animId Идентификатор анимации.
   * @param index Порядковый номер кадра.
   * @param half Половина split-кадра (`top`/`bottom`); опускается для одиночного кадра.
   * @returns URI сохранённого кадра.
   */
  async saveAnimationFrame(
    sourceUri: string,
    animId: string,
    index: number,
    half?: FrameHalf,
  ): Promise<string> {
    const dir = new Directory(imagesDirectory, `anim_${animId}`);
    if (!dir.exists) {
      dir.create({ intermediates: true });
    }
    const destination = new File(dir, this.frameFileName(index, half));
    await new File(sourceUri).copy(destination);
    return destination.uri;
  },

  /** URI папки кадров анимации (`images/anim_<animId>/`). */
  animationDirUri(animId: string): string {
    return new Directory(imagesDirectory, `anim_${animId}`).uri;
  },

  /** URI конкретного кадра по индексу (опц. половина split-кадра). */
  animationFrameUri(framesDir: string, index: number, half?: FrameHalf): string {
    return new File(new Directory(framesDir), this.frameFileName(index, half)).uri;
  },

  /** Удаляет папку анимации со всеми кадрами. Отсутствие — не ошибка. */
  deleteAnimation(framesDir: string): void {
    const dir = new Directory(framesDir);
    if (dir.exists) {
      dir.delete();
    }
  },
};
