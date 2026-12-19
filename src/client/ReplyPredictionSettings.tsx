import { useId } from 'react';
import {
  Button,
  SettingsForm,
  SettingsFormModel,
  SettingsValueField,
  Switch,
  Tag,
  settingsTextField,
  type SettingsFieldView,
  type SettingsFormShellState,
} from '@deepseek-ai/dsh-client-ui-primitives';

export interface PredictorFormSnapshot extends SettingsFormShellState {
  readonly enabled: SettingsFieldView;
  readonly preferFastModel: SettingsFieldView;
  readonly predictOnOpen: SettingsFieldView;
  readonly provider: SettingsFieldView;
  readonly model: SettingsFieldView;
  readonly maxContextMessages: SettingsFieldView;
  readonly maxInputChars: SettingsFieldView;
  readonly maxOutputTokens: SettingsFieldView;
  readonly timeoutMs: SettingsFieldView;
  readonly styleHint: SettingsFieldView;
}

function createBooleanField(key: string) {
  return {
    ...settingsTextField(key),
    format: (value: unknown) => (value === false ? 'false' : 'true'),
    parse: (text: string) => {
      const normalized = text.trim().toLowerCase();
      if (normalized === 'true') return { kind: 'set' as const, value: true };
      if (normalized === 'false') return { kind: 'set' as const, value: false };
      return undefined;
    },
  };
}

function createBoundedIntField(key: string, min: number, max: number) {
  return {
    ...settingsTextField(key),
    format: (value: unknown) => (value === undefined || value === null ? '' : String(value)),
    parse: (text: string) => {
      const trimmed = text.trim();
      if (trimmed === '') return { kind: 'clear' as const };
      if (!/^\d+$/u.test(trimmed)) return undefined;
      const num = Number(trimmed);
      if (!Number.isInteger(num) || num < min || num > max) return undefined;
      return { kind: 'set' as const, value: num };
    },
  };
}

/** 构造与 DSH 插件页兼容的 SettingsFormModel */
export class PredictorSettingsForm {
  private readonly form: SettingsFormModel;
  readonly state: {
    getSnapshot(): PredictorFormSnapshot;
    subscribe(listener: () => void): () => void;
  };

  constructor(scope: unknown) {
    this.form = new SettingsFormModel(scope, [
      createBooleanField('enabled'),
      createBooleanField('preferFastModel'),
      createBooleanField('predictOnOpen'),
      {
        ...settingsTextField('provider'),
        format: (value: unknown) => (typeof value === 'string' ? value : ''),
        parse: (text: string) => {
          const trimmed = text.trim();
          return trimmed === '' ? { kind: 'set', value: '' } : { kind: 'set', value: trimmed };
        },
      },
      {
        ...settingsTextField('model'),
        format: (value: unknown) => (typeof value === 'string' ? value : ''),
        parse: (text: string) => {
          const trimmed = text.trim();
          return trimmed === '' ? { kind: 'set', value: '' } : { kind: 'set', value: trimmed };
        },
      },
      createBoundedIntField('maxContextMessages', 2, 20),
      createBoundedIntField('maxInputChars', 500, 24000),
      createBoundedIntField('maxOutputTokens', 16, 512),
      createBoundedIntField('timeoutMs', 2000, 60000),
      {
        ...settingsTextField('styleHint'),
        format: (value: unknown) => (typeof value === 'string' ? value : ''),
        parse: (text: string) => ({ kind: 'set', value: text.trim() }),
      },
    ]);

    this.state = this.form.bind(() => ({
      ...this.form.shell(),
      enabled: this.form.field('enabled'),
      preferFastModel: this.form.field('preferFastModel'),
      predictOnOpen: this.form.field('predictOnOpen'),
      provider: this.form.field('provider'),
      model: this.form.field('model'),
      maxContextMessages: this.form.field('maxContextMessages'),
      maxInputChars: this.form.field('maxInputChars'),
      maxOutputTokens: this.form.field('maxOutputTokens'),
      timeoutMs: this.form.field('timeoutMs'),
      styleHint: this.form.field('styleHint'),
    }));
  }

  inject() {
    return {
      hooks: {
        predictorForm: this.state,
      },
      ...this.form.actions(),
    };
  }

  dispose(): void {
    this.form.dispose();
  }
}

export interface ReplyPredictionSettingsProps {
  readonly usePredictorForm: <R>(selector: (state: PredictorFormSnapshot) => R) => R;
  readonly edit: (key: string, value: string) => void;
  readonly resetField: (key: string) => void;
  readonly save: () => void;
  readonly discard: () => void;
  readonly t: (key: string) => string;
}

/**
 * 插件设置面板（挂载至 `plugins.bundle.config`）。
 */
export function ReplyPredictionSettings(props: ReplyPredictionSettingsProps) {
  const { t } = props;
  const providerId = useId();
  const modelId = useId();
  const maxMsgsId = useId();
  const maxCharsId = useId();
  const maxTokensId = useId();
  const timeoutId = useId();
  const styleHintId = useId();

  const state = props.usePredictorForm((v) => v);
  const disabled = !state.writable || state.saving;
  const enabledChecked = state.enabled.text !== 'false';
  const preferFastModelChecked = state.preferFastModel.text !== 'false';
  const predictOnOpenChecked = state.predictOnOpen.text !== 'false';

  const labels = {
    save: t('settings.save'),
    discard: t('settings.discard'),
    saving: t('settings.saving'),
    readOnly: t('settings.readOnly'),
    saveFailed: t('settings.saveFailed'),
  };

  return (
    <SettingsForm labels={labels} state={state} onSave={props.save} onDiscard={props.discard}>
      <p className="dsh-rp-settings-notice">{t('settings.notice')}</p>

      <div className="dsh-rp-switch-row">
        <div className="dsh-rp-switch-copy">
          <div className="dsh-rp-switch-label-row">
            <span>{t('settings.enabled')}</span>
            {state.enabled.overridden && (
              <>
                <Tag tone="neutral">{t('settings.overridden')}</Tag>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={disabled}
                  onClick={() => props.resetField('enabled')}
                >
                  {t('settings.reset')}
                </Button>
              </>
            )}
          </div>
          <span className="dsh-rp-switch-hint">{t('settings.enabledHint')}</span>
        </div>
        <Switch
          checked={enabledChecked}
          disabled={disabled}
          label={t('settings.enabled')}
          onChange={(checked) => props.edit('enabled', checked ? 'true' : 'false')}
        />
      </div>

      <div className="dsh-rp-switch-row">
        <div className="dsh-rp-switch-copy">
          <div className="dsh-rp-switch-label-row">
            <span>{t('settings.preferFastModel')}</span>
            {state.preferFastModel.overridden && (
              <>
                <Tag tone="neutral">{t('settings.overridden')}</Tag>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={disabled}
                  onClick={() => props.resetField('preferFastModel')}
                >
                  {t('settings.reset')}
                </Button>
              </>
            )}
          </div>
          <span className="dsh-rp-switch-hint">{t('settings.preferFastModelHint')}</span>
        </div>
        <Switch
          checked={preferFastModelChecked}
          disabled={disabled}
          label={t('settings.preferFastModel')}
          onChange={(checked) => props.edit('preferFastModel', checked ? 'true' : 'false')}
        />
      </div>

      <div className="dsh-rp-switch-row">
        <div className="dsh-rp-switch-copy">
          <div className="dsh-rp-switch-label-row">
            <span>{t('settings.predictOnOpen')}</span>
            {state.predictOnOpen.overridden && (
              <>
                <Tag tone="neutral">{t('settings.overridden')}</Tag>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={disabled}
                  onClick={() => props.resetField('predictOnOpen')}
                >
                  {t('settings.reset')}
                </Button>
              </>
            )}
          </div>
          <span className="dsh-rp-switch-hint">{t('settings.predictOnOpenHint')}</span>
        </div>
        <Switch
          checked={predictOnOpenChecked}
          disabled={disabled}
          label={t('settings.predictOnOpen')}
          onChange={(checked) => props.edit('predictOnOpen', checked ? 'true' : 'false')}
        />
      </div>

      <SettingsValueField
        id={providerId}
        label={t('settings.provider')}
        hint={t('settings.providerHint')}
        placeholder={t('settings.providerPlaceholder')}
        {...state.provider}
        overriddenLabel={t('settings.overridden')}
        resetLabel={t('settings.reset')}
        invalidLabel={t('settings.invalid')}
        disabled={disabled}
        onEdit={(v) => props.edit('provider', v)}
        onReset={() => props.resetField('provider')}
      />

      <SettingsValueField
        id={modelId}
        label={t('settings.model')}
        hint={t('settings.modelHint')}
        placeholder={t('settings.modelPlaceholder')}
        {...state.model}
        overriddenLabel={t('settings.overridden')}
        resetLabel={t('settings.reset')}
        invalidLabel={t('settings.invalid')}
        disabled={disabled}
        onEdit={(v) => props.edit('model', v)}
        onReset={() => props.resetField('model')}
      />

      <SettingsValueField
        id={maxMsgsId}
        label={t('settings.maxContextMessages')}
        hint={t('settings.maxContextMessagesHint')}
        {...state.maxContextMessages}
        overriddenLabel={t('settings.overridden')}
        resetLabel={t('settings.reset')}
        invalidLabel={t('settings.invalid')}
        disabled={disabled}
        onEdit={(v) => props.edit('maxContextMessages', v)}
        onReset={() => props.resetField('maxContextMessages')}
      />

      <SettingsValueField
        id={maxCharsId}
        label={t('settings.maxInputChars')}
        hint={t('settings.maxInputCharsHint')}
        {...state.maxInputChars}
        overriddenLabel={t('settings.overridden')}
        resetLabel={t('settings.reset')}
        invalidLabel={t('settings.invalid')}
        disabled={disabled}
        onEdit={(v) => props.edit('maxInputChars', v)}
        onReset={() => props.resetField('maxInputChars')}
      />

      <SettingsValueField
        id={maxTokensId}
        label={t('settings.maxOutputTokens')}
        hint={t('settings.maxOutputTokensHint')}
        {...state.maxOutputTokens}
        overriddenLabel={t('settings.overridden')}
        resetLabel={t('settings.reset')}
        invalidLabel={t('settings.invalid')}
        disabled={disabled}
        onEdit={(v) => props.edit('maxOutputTokens', v)}
        onReset={() => props.resetField('maxOutputTokens')}
      />

      <SettingsValueField
        id={timeoutId}
        label={t('settings.timeoutMs')}
        hint={t('settings.timeoutMsHint')}
        {...state.timeoutMs}
        overriddenLabel={t('settings.overridden')}
        resetLabel={t('settings.reset')}
        invalidLabel={t('settings.invalid')}
        disabled={disabled}
        onEdit={(v) => props.edit('timeoutMs', v)}
        onReset={() => props.resetField('timeoutMs')}
      />

      <SettingsValueField
        id={styleHintId}
        label={t('settings.styleHint')}
        hint={t('settings.styleHintDesc')}
        placeholder={t('settings.styleHintPlaceholder')}
        {...state.styleHint}
        overriddenLabel={t('settings.overridden')}
        resetLabel={t('settings.reset')}
        invalidLabel={t('settings.invalid')}
        disabled={disabled}
        onEdit={(v) => props.edit('styleHint', v)}
        onReset={() => props.resetField('styleHint')}
      />
    </SettingsForm>
  );
}
