import { authFields } from "../../config/fields";
import { zodResolver } from "@hookform/resolvers/zod";
import { ClipboardPaste } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { PersonIcon } from "../../assets/icons";
import { AppLogo } from "../../components/ui/AppLogo";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { FormField } from "../../components/ui/FormField";
import { SectionTitle } from "../../components/ui/SectionTitle";
import { TextInput } from "../../components/ui/TextInput";
import { ERROR_MESSAGES } from "../../config/errors";
import { useSessionStore } from "../../store/useSessionStore";
import { authSchema, type AuthFormValues } from "./authSchema";

export function AuthPage() {
  const { status, error, login, clearError } = useSessionStore();
  const [pasting, setPasting] = useState(false);
  const { register, handleSubmit, setValue, setError, setFocus, formState } =
    useForm<AuthFormValues>({
      resolver: zodResolver(authSchema),
      defaultValues: { accessToken: "" },
    });
  const submitting = status === "submitting" || formState.isSubmitting;
  const message = formState.errors.accessToken?.message ?? error;
  const submit = handleSubmit(({ accessToken }) => login(accessToken));

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  async function pasteKey() {
    clearError();
    setPasting(true);
    let text: string;
    try {
      text = await navigator.clipboard.readText();
    } catch {
      setError("accessToken", {
        message: ERROR_MESSAGES.CLIPBOARD_READ_FAILED,
      });
      setFocus("accessToken");
      return;
    } finally {
      setPasting(false);
    }
    setValue("accessToken", text.trim(), { shouldDirty: true });
    await submit();
  }

  return (
    <main className="app-shell flex w-[min(100%,440px)] flex-col items-center justify-center gap-7 px-5 py-8 narrow:px-3">
      <AppLogo />
      <Card className="w-full">
        <SectionTitle icon={<PersonIcon />}>Авторизация</SectionTitle>
        <form noValidate onSubmit={submit}>
          <FormField
            label="Ключ доступа"
            required={authFields.accessToken.required}
            htmlFor="accessToken"
            error={message}
          >
            <div className="relative">
              <TextInput
                {...register("accessToken", { onChange: clearError })}
                id="accessToken"
                type="password"
                required={authFields.accessToken.required}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="go"
                placeholder="введите ключ"
                aria-label="Ключ доступа"
                aria-invalid={!!message}
                aria-describedby={message ? "accessToken-error" : undefined}
                disabled={submitting}
                className="pr-12! text-base!"
              />
              <button
                type="button"
                aria-label="Вставить ключ и войти"
                disabled={submitting || pasting}
                onClick={pasteKey}
                className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center rounded-[10px] text-muted active:text-accent disabled:opacity-50"
              >
                <ClipboardPaste aria-hidden="true" size={20} strokeWidth={1.75} />
              </button>
            </div>
          </FormField>
          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            disabled={pasting}
            className="w-full"
          >
            Войти
          </Button>
        </form>
      </Card>
    </main>
  );
}
