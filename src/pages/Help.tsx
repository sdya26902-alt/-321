import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/convex/_generated/api";
import { useI18n } from "@/lib/i18n";
import { useMutation, useQuery } from "convex/react";
import { CheckCircle2, Flag, Loader2, MessageSquare } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

export default function Help() {
  const { t } = useI18n();
  const createReport = useMutation(api.reports.create);
  const myReports = useQuery(api.reports.listMine);

  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const submit = async () => {
    if (subject.trim().length < 3 || message.trim().length < 5) return;
    setSending(true);
    try {
      await createReport({ subject, message });
      toast.success(t("doctorApp.register.sent"));
      setSubject("");
      setMessage("");
    } catch {
      toast.error(t("common.error"));
    } finally {
      setSending(false);
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-black">{t("settings.help")}</h1>

      <Card className="mt-5 rounded-3xl border-border/70 p-5 shadow-soft">
        <p className="mb-4 flex items-center gap-2 text-sm font-black">
          <Flag className="h-4 w-4 text-primary" />
          {t("settings.help.sub")}
        </p>
        <div className="space-y-4">
          <label className="block">
            <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("reports.subject", {})}</Label>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} className="rounded-xl" placeholder="..." />
          </label>
          <label className="block">
            <Label className="mb-1.5 text-xs font-bold text-muted-foreground">{t("reports.message", {})}</Label>
            <Textarea value={message} onChange={(e) => setMessage(e.target.value)} rows={5} className="rounded-xl" placeholder="..." />
          </label>
          <Button
            onClick={submit}
            className="w-full rounded-full"
            disabled={sending || subject.trim().length < 3 || message.trim().length < 5}
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : t("appt.rate.submit")}
          </Button>
        </div>
      </Card>

      {myReports && myReports.length > 0 && (
        <Card className="mt-4 rounded-3xl border-border/70 p-5 shadow-soft">
          <p className="mb-3 flex items-center gap-2 text-sm font-black">
            <MessageSquare className="h-4 w-4 text-primary" />
            {t("reports.previous", {})}
          </p>
          <div className="space-y-3">
            {myReports.map((r) => (
              <div key={r._id} className="rounded-2xl border border-border/60 bg-background p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold">{r.subject}</p>
                  <span className="text-[11px] font-bold text-muted-foreground">{t("admin." + r.status)}</span>
                </div>
                <p className="mt-1.5 text-sm leading-6 text-muted-foreground">{r.message}</p>
                {r.status === "resolved" && (
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-bold text-emerald-600">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {t("admin.resolved")}
                  </p>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
