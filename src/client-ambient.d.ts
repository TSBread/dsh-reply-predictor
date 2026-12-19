declare module '@deepseek-ai/dsh-client-store' {
  export interface ObservableSnapshot<T> {
    getSnapshot(): T;
    subscribe(listener: () => void): () => void;
  }

  export interface SnapshotStore<T> extends ObservableSnapshot<T> {
    set(value: T): void;
  }

  export function createSnapshotStore<T>(initial: T): SnapshotStore<T>;
}

declare module '@deepseek-ai/dsh-api-gateway/client' {
  export class RemoteStreamCarrierError extends Error {
    constructor(message: string);
  }
}

declare module '@deepseek-ai/dsh-client-ui-primitives' {
  import type { ReactNode } from 'react';

  export interface SettingsFieldView {
    readonly text: string;
    readonly overridden: boolean;
    readonly invalid: boolean;
  }

  export interface SettingsFormShellState {
    readonly writable: boolean;
    readonly dirty: boolean;
    readonly saving: boolean;
    readonly valid: boolean;
    readonly error: string | null;
  }

  export interface SettingsFormLabels {
    readonly save: string;
    readonly discard: string;
    readonly saving: string;
    readonly readOnly?: string;
    readonly saveFailed?: string;
  }

  export const SettingsForm: (props: {
    labels: SettingsFormLabels;
    state: SettingsFormShellState;
    onSave: () => void;
    onDiscard: () => void;
    children?: ReactNode;
  }) => JSX.Element;

  export const SettingsValueField: (props: {
    id: string;
    label: string;
    hint?: string;
    text: string;
    overridden: boolean;
    invalid: boolean;
    overriddenLabel: string;
    resetLabel: string;
    invalidLabel: string;
    disabled?: boolean;
    placeholder?: string;
    onEdit: (value: string) => void;
    onReset: () => void;
  }) => JSX.Element;

  export const Switch: (props: {
    checked: boolean;
    onChange: (checked: boolean) => void;
    label: string;
    disabled?: boolean;
    title?: string;
    className?: string;
  }) => JSX.Element;

  export const Tag: (props: {
    tone?: 'neutral' | 'info' | 'warning' | 'danger' | 'success';
    children?: ReactNode;
  }) => JSX.Element;

  export const Button: (props: {
    size?: 'sm' | 'md';
    variant?: 'primary' | 'outline' | 'ghost';
    disabled?: boolean;
    onClick?: () => void;
    children?: ReactNode;
  }) => JSX.Element;

  export interface SettingsFieldSpec {
    readonly key: string;
    readonly parse: (text: string) =>
      | { readonly kind: 'set'; readonly value: unknown }
      | { readonly kind: 'clear' }
      | undefined;
    readonly format?: (value: unknown) => string;
  }

  export function settingsTextField(key: string): SettingsFieldSpec;
  export function settingsNumberField(key: string, options?: { integer?: boolean; min?: number; max?: number }): SettingsFieldSpec;

  export class SettingsFormModel {
    constructor(scope: unknown, fields: SettingsFieldSpec[]);
    shell(): SettingsFormShellState;
    field(key: string): SettingsFieldView;
    bind<T>(selector: () => T): {
      getSnapshot(): T;
      subscribe(listener: () => void): () => void;
    };
    actions(): {
      edit: (key: string, text: string) => void;
      resetField: (key: string) => void;
      save: () => void;
      discard: () => void;
    };
    dispose(): void;
  }
}

declare module '@deepseek-ai/dsh-typert-protocol/remote-info' {
  export function createTypertRemoteInfo(spec: Record<string, unknown>, zod: unknown): {
    readonly package: string;
    readonly descriptors: readonly Record<string, unknown>[];
    readonly methods: Record<string, unknown>;
  };
}
