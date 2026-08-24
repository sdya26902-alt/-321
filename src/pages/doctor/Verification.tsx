// Doctor verification page — upload identity documents, track review status.
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useI18n } from "@/lib/i18n";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useMutation, useQuery } from "convex/react";
import {
  AlertTriangle,
  BadgeCheck,
  Clock,
  Eye,
  FileText,
  IdCard,
  Image as ImageIcon,
  Loader2,
  Lock,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type DocType = "license" | "id" | "photo" | "other";

const DOC_SLOTS: { type: DocType; key: string; hintKey: string; icon: typeof FileText; required?: boolean }[] = [
  { type: "license", key: "verify.doc.license", hintKey: "verify.doc.license.hint", icon: FileText, required: true },
  { type: "id", key: "verify.doc.id", hintKey: "verify.doc.id.hint", icon: IdCard },
  { type: "photo", key: "verify.doc.photo", hintKey: "verify.doc.photo.hint", icon: ImageIcon },
  { type: "other", key: "verify.doc.other", hintKey: "verify.doc.other.hint", icon: FileText },
];

function fileSizeLabel(size?: number): string {
  if (!size) return "";
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export default function DoctorVerification() {
  const { t, lang } = useI18n();
  const data = useQuery(api.verification.myDocuments);
  const getUploadUrl = useMutation(api.verification.getUploadUrl);
  const addDocument = useMutation(api.verification.addDocument);
  const deleteDocument = useMutation(api.verification.deleteDocument);

  const [uploading, setUploading] = useState<DocType | null>(null);
  const [otherLabel, setOtherLabel] = useState("");

  const upload = async (docType: DocType, file: File, label?: string) => {
    if (!file) return;
    setUploading(docType);
    try {
      const uploadUrl = await getUploadUrl();
      const res = await fetch(uploadUrl, {
        method: "POST",
        headers: { "Content-Type": file.type || "application/octet-stream" },
        body: file,
      });
      if (!res.ok) throw new Error("upload_failed");
      const { storageId } = (await res.json()) as { storageId: string };
      await addDocument({
        docType,
        label,
        storageId: storageId as Id<"_storage">,
        fileName: file.name,
        mimeType: file.type || undefined,
        size: file.size,
      });
      toast.success(t("verify.uploaded"));
      if (docType === "other") setOtherLabel("");
    } catch {
      toast.error(t("common.error"));
    } finally {
      setUploading(null);
    }
  };

  const remove = async (docId: string) => {
    try {
      await deleteDocument({ docId: docId as Id<"doctor_documents"> });
      toast.success(t("verify.deleted"));
    } catch {
      toast.error(t("common.error"));
    }
  };

  if (data === undefined) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 rounded-3xl" />
        <Skeleton className="h-72 rounded-3xl" />
      </div>
    );
  }

  const { doctor, documents } = data;
  const status = doctor.status;
  const suspended = status === "suspended";

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <ShieldCheck className="h-6 w-6" />
        </span>
        <div>
          <h1 className="text-2xl font-black">{t("verify.title")}</h1>
          <p className="text-sm text-muted-foreground">{t("verify.subtitle")}</p>
        </div>
      </div>

      {/* Status banner */}
      <Card className="rounded-3xl border-border/70 p-5 shadow-soft">
        <div className="flex flex-wrap items-center gap-3">
          <Badge
            variant="outline"
            className={cn(
              "rounded-full",
              status === "approved" && "border-emerald-200 bg-emerald-50 text-emerald-700",
              status === "pending" && "border-amber-200 bg-amber-50 text-amber-700",
              status === "rejected" && "border-rose-200 bg-rose-50 text-rose-700",
              status === "suspended" && "border-zinc-300 bg-zinc-100 text-zinc-700",
            )}
          >
            {status === "approved" ? t("admin.approved") : status === "pending" ? t("admin.pending") : status === "rejected" ? t("admin.rejected") : t("admin.suspended")}
          </Badge>
          {status === "approved" && (
            <Badge className="rounded-full border-emerald-200 bg-emerald-50 text-emerald-700">
              <BadgeCheck className="h-3.5 w-3.5" />
              {t("verify.verifiedBadge")}
            </Badge>
          )}
          <p className="text-sm font-semibold text-muted-foreground">
            {status === "approved" && t("verify.status.approved")}
            {status === "pending" && t("verify.status.pending")}
            {status === "rejected" && t("verify.status.rejected")}
            {status === "suspended" && t("verify.status.suspended")}
          </p>
        </div>
        {status === "rejected" && doctor.rejectionReason && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-bold">{t("verify.reason")}:</p>
              <p className="mt-0.5">{doctor.rejectionReason}</p>
            </div>
          </div>
        )}
        {status === "suspended" && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            <Lock className="mt-0.5 h-4 w-4 shrink-0" />
            <p>{t("verify.suspendedNote")}</p>
          </div>
        )}
        {status === "pending" && (
          <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            <Clock className="h-3.5 w-3.5" />
            {t("verify.pendingNote")}
          </p>
        )}
      </Card>

      {/* Upload */}
      {!suspended && (
        <Card className="rounded-3xl border-border/70 p-6 shadow-soft">
          <h2 className="mb-1 flex items-center gap-2 text-lg font-black">
            <UploadCloud className="h-5 w-5 text-primary" />
            {t("verify.uploadTitle")}
          </h2>
          <p className="mb-5 text-xs text-muted-foreground">{t("verify.uploadNote")}</p>

          <div className="grid gap-4 sm:grid-cols-2">
            {DOC_SLOTS.map((slot) => {
              const existing = documents.find((d) => d.docType === slot.type);
              return (
                <label
                  key={slot.type}
                  className={`flex cursor-pointer flex-col gap-2 rounded-2xl border-2 border-dashed p-4 transition-colors ${
                    existing
                      ? "border-emerald-300 bg-emerald-50/50"
                      : "border-border bg-background hover:border-primary/50 hover:bg-primary/5"
                  }`}
                >
                  <span className="flex items-center gap-2 text-sm font-black">
                    <slot.icon className="h-4 w-4 text-primary" />
                    {t(slot.key)}
                    {slot.required && <span className="text-destructive">*</span>}
                  </span>
                  <span className="text-xs text-muted-foreground">{t(slot.hintKey)}</span>
                  {slot.type === "other" && (
                    <Input
                      value={otherLabel}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setOtherLabel(e.target.value)}
                      placeholder={t("verify.otherLabel")}
                      className="mt-1 h-9 rounded-xl text-xs"
                      disabled={uploading !== null}
                    />
                  )}
                  <input
                    type="file"
                    accept=".pdf,image/*"
                    className="hidden"
                    disabled={uploading !== null}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void upload(slot.type, file, slot.type === "other" ? otherLabel.trim() || undefined : undefined);
                      e.currentTarget.value = "";
                    }}
                  />
                  {uploading === slot.type && (
                    <span className="flex items-center gap-1.5 text-xs font-bold text-primary">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {t("common.loading")}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        </Card>
      )}

      {/* Documents list */}
      <Card className="rounded-3xl border-border/70 p-6 shadow-soft">
        <h2 className="mb-4 text-lg font-black">{t("verify.documents")}</h2>
        {documents.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
            {t("verify.noDocs")}
          </p>
        ) : (
          <div className="space-y-3">
            {documents.map((doc) => (
              <div
                key={doc._id}
                className="flex flex-wrap items-center gap-3 rounded-2xl border border-border/70 bg-background p-4"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  {doc.docType === "id" ? <IdCard className="h-5 w-5" /> : doc.docType === "photo" ? <ImageIcon className="h-5 w-5" /> : <FileText className="h-5 w-5" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">
                    {doc.docType === "other"
                      ? doc.label || t("verify.doc.other")
                      : t(`verify.doc.${doc.docType}`)}
                  </p>
                  <p className="truncate text-xs text-muted-foreground" dir="ltr">
                    {doc.fileName ?? ""} {fileSizeLabel(doc.size)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{relativeTime(doc.uploadedAt, lang)}</p>
                </div>
                <Badge
                  variant="outline"
                  className={`rounded-full ${
                    doc.status === "approved"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                      : doc.status === "rejected"
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : "border-amber-200 bg-amber-50 text-amber-700"
                  }`}
                >
                  {doc.status === "approved" ? t("admin.approved") : doc.status === "rejected" ? t("admin.rejected") : t("admin.pending")}
                </Badge>
                <div className="flex gap-2">
                  {doc.url && (
                    <Button asChild size="sm" variant="outline" className="rounded-full">
                      <a href={doc.url} target="_blank" rel="noreferrer">
                        <Eye className="h-4 w-4" />
                        {t("verify.view")}
                      </a>
                    </Button>
                  )}
                  {!suspended && (
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-full text-destructive"
                      onClick={() => void remove(doc._id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <Lock className="h-3.5 w-3.5" />
        {t("verify.privacy")}
      </p>
    </div>
  );
}
