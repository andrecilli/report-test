import { WizardProvider } from '@/components/wizard/WizardContext.tsx';
import { WizardShell } from '@/components/wizard/WizardShell.tsx';

export default function GeradorPage() {
  return (
    <WizardProvider>
      <WizardShell />
    </WizardProvider>
  );
}
