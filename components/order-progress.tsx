import { Check } from "lucide-react";
import { statusLabels, type OrderStatus } from "@/lib/types";
import styles from "./order-progress.module.css";

const steps = ["pending", "confirmed", "shipped", "delivered"] as const;

export function OrderProgress({ status }: { status: OrderStatus }) {
  const currentStep = steps.findIndex((step) => step === status);
  if (currentStep < 0) return null;

  return (
    <ol className={styles.progress} aria-label="অর্ডারের অগ্রগতি">
      {steps.map((step, index) => (
        <li key={step} aria-current={index === currentStep ? "step" : undefined} data-reached={index <= currentStep}>
          <span className={styles.marker} aria-hidden="true">
            {index < currentStep && <Check size={15} strokeWidth={3} />}
          </span>
          <span>{statusLabels[step]}</span>
        </li>
      ))}
    </ol>
  );
}
