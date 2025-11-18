declare module 'html-to-text' {
  export interface HtmlToTextOptions {
    wordwrap?: number | false;
    tables?: boolean;
    ignoreHref?: boolean;
    ignoreImage?: boolean;
    [key: string]: any;
  }

  export function htmlToText(html: string, options?: HtmlToTextOptions): string;
}
