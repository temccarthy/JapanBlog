// Stand-ins for the packages that reach outside this machine, so the site's
// own modules (lib/email.ts, lib/stored-media.ts) really run.
import { render } from "@react-email/components";
import type { ReactElement } from "react";

type Sent = { to: string; subject: string; react: ReactElement };

export const outbox: Sent[] = [];
export const mail = { failing: false };

const rejected = { data: null, error: { message: "The email service is down." } };

export class FakeResend {
  emails = {
    send: async (email: Sent) => {
      if (mail.failing) return rejected;
      outbox.push(email);
      return { data: { id: `email-${outbox.length}` }, error: null };
    },
  };
  batch = {
    send: async (emails: Sent[]) => {
      if (mail.failing) return rejected;
      const data = emails.map((email) => ({ id: `email-${outbox.push(email)}` }));
      return { data: { data }, error: null };
    },
  };
}

export const textOf = (email: Sent) => render(email.react);

export type StoredFile = { url: string; pathname: string; size: number; uploadedAt: Date };

export const store = { files: [] as StoredFile[], failing: false };

export const fakeBlob = {
  list: async () => {
    if (store.failing) throw new Error("Photo storage is down.");
    return { blobs: [...store.files], hasMore: false, cursor: undefined };
  },
  del: async (urls: string | string[]) => {
    const gone = new Set([urls].flat());
    store.files = store.files.filter((file) => !gone.has(file.url));
  },
};

// No request exists outside the site.
export const fakeHeaders = {
  headers: async () => new Headers({ host: "site.example.test" }),
};
export const fakeCache = { revalidatePath: () => {}, revalidateTag: () => {} };

export function resetFakes() {
  outbox.length = 0;
  mail.failing = false;
  store.files = [];
  store.failing = false;
}
