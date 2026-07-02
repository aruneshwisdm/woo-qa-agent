declare module 'pngjs' {
  import { Writable, Readable } from 'stream';

  interface PNGOptions {
    width?: number;
    height?: number;
    fill?: boolean;
    checkCRC?: boolean;
    deflateChunkSize?: number;
    deflateLevel?: number;
    deflateStrategy?: number;
    deflateFactory?: any;
    filterType?: number | number[];
    colorType?: number;
    inputColorType?: number;
    bitDepth?: number;
    inputHasAlpha?: boolean;
    bgColor?: { red: number; green: number; blue: number };
  }

  class PNG extends Writable {
    constructor(options?: PNGOptions);
    width: number;
    height: number;
    data: Buffer;
    gamma: number;

    pack(): Readable;
    parse(data: Buffer, callback?: (error: Error | null, data: PNG) => void): PNG;
    on(event: string, callback: (...args: any[]) => void): this;

    static sync: {
      read(buffer: Buffer, options?: PNGOptions): PNG;
      write(png: PNG, options?: PNGOptions): Buffer;
    };
  }

  export { PNG };
}
