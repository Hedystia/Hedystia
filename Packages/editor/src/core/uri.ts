export interface UriComponents {
  scheme: string;
  authority?: string;
  path?: string;
  query?: string;
  fragment?: string;
}

export class URI {
  readonly scheme: string;
  readonly authority: string;
  readonly path: string;
  readonly query: string;
  readonly fragment: string;

  constructor(components: UriComponents) {
    this.scheme = components.scheme;
    this.authority = components.authority ?? "";
    this.path = components.path ?? "";
    this.query = components.query ?? "";
    this.fragment = components.fragment ?? "";
  }

  get fsPath(): string {
    return this.path;
  }

  with(change: Partial<UriComponents>): URI {
    return new URI({
      scheme: change.scheme ?? this.scheme,
      authority: change.authority ?? this.authority,
      path: change.path ?? this.path,
      query: change.query ?? this.query,
      fragment: change.fragment ?? this.fragment,
    });
  }

  toString(): string {
    let result = `${this.scheme}:`;
    if (this.authority || this.scheme === "file") {
      result += `//${this.authority}`;
    }
    result += this.path;
    if (this.query) {
      result += `?${this.query}`;
    }
    if (this.fragment) {
      result += `#${this.fragment}`;
    }
    return result;
  }

  toJSON(): UriComponents {
    return {
      scheme: this.scheme,
      authority: this.authority,
      path: this.path,
      query: this.query,
      fragment: this.fragment,
    };
  }

  static parse(value: string): URI {
    const match =
      /^([a-zA-Z][a-zA-Z0-9+.-]*):(?:\/\/([^/?#]*))?([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/.exec(value);
    if (!match) {
      return URI.file(value);
    }
    return new URI({
      scheme: match[1]!.toLowerCase(),
      authority: match[2] ? decodeURIComponent(match[2]) : "",
      path: match[3] ?? "",
      query: match[4] ?? "",
      fragment: match[5] ?? "",
    });
  }

  static file(path: string): URI {
    const normalized = path.replace(/\\/g, "/");
    return new URI({
      scheme: "file",
      path: normalized.startsWith("/") ? normalized : `/${normalized}`,
    });
  }

  static from(components: UriComponents): URI {
    return new URI(components);
  }

  static revive(data: UriComponents | URI): URI {
    return data instanceof URI ? data : new URI(data);
  }

  static isUri(value: unknown): value is URI {
    return value instanceof URI;
  }
}

export const Uri = URI;
