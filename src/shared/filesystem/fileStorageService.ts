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
};
