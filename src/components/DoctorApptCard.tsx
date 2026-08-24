import { InitialsAvatar, StatusBadge } from "@/components/shared";
import { Card } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n";
import { formatPrice, formatTime } from "@/lib/format";
import { Clock, Phone, Wallet } from "lucide-react";
import { Link } from "react-router";

export type DoctorAppt = {
  _id: string;
  bookingNumber: string;
  date: string;
  startTime: string;
  endTime: string;
  fee: number;
  status: string;
  paymentStatus: string;
  patientName: string;
  patientPhone?: string;
  patientNote?: string;
  clinicName: string;
};

export function DoctorApptCard({ a }: { a: DoctorAppt }) {
  const { t, lang } = useI18n();
  return (
    <Link to={`/doctor/appointments/${a._id}`}>
      <Card className="shadow-soft rounded-2xl border-border/70 p-4 transition-shadow hover:shadow-lift">
        <div className="flex items-start gap-3.5">
          <InitialsAvatar name={a.patientName} className="h-12 w-12 rounded-2xl" textClassName="text-base" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate font-black">{a.patientName}</p>
              <StatusBadge status={a.status} />
            </div>
            <p className="mt-1 flex items-center gap-1.5 text-sm">
              <Clock className="h-3.5 w-3.5 text-primary/70" />
              <b>{formatTime(a.startTime, lang, t)}</b>
              <span className="text-muted-foreground">— {formatTime(a.endTime, lang, t)}</span>
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
              {a.patientPhone && (
                <span dir="ltr" className="flex items-center gap-1">
                  <Phone className="h-3 w-3" />
                  {a.patientPhone}
                </span>
              )}
              <span className="flex items-center gap-1">
                <Wallet className="h-3 w-3" />
                {formatPrice(a.fee, lang, t)}
              </span>
            </div>
            {a.patientNote && (
              <p className="mt-1.5 truncate rounded-lg bg-secondary/60 px-2 py-1 text-xs text-secondary-foreground">
                {a.patientNote}
              </p>
            )}
          </div>
        </div>
      </Card>
    </Link>
  );
}
