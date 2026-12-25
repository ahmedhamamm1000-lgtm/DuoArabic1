import React, { useState } from 'react';
import { AlertTriangle, Loader2, LogOut, Trash2 } from 'lucide-react';
import { Button3D } from '@/src/components/ui/Button3D';
import { Modal } from '@/src/components/ui/Overlay';

export const LogoutConfirmModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void> | void;
  username?: string;
}> = ({ open, onClose, onConfirm, username }) => {
  const [busy, setBusy] = useState(false);

  const handleConfirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="تحذير وتأكيد تسجيل الخروج" maxWidthClass="max-w-md">
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border-2 border-[#FFC800]/60 bg-[#FFF8DB] p-3.5 text-sm font-bold text-[#7A5000] dark:border-[#FFC800]/40 dark:bg-[#3A2E10] dark:text-[#FFD966]">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="space-y-1">
            <p className="font-black">تحذير مهم قبل تسجيل الخروج!</p>
            <p className="text-xs leading-relaxed">
              حسابك {username ? <strong className="font-en" dir="ltr">@{username}</strong> : ''} محفوظ بشكل <strong>دائم للأبد</strong> على هذا الجهاز ولن يتم تسجيل خروجك تلقائيًا. إذا أكّدت الخروج الآن، ستحتاج لتسجيل الدخول بحساب Google مرة أخرى للعودة.
            </p>
          </div>
        </div>

        <p className="text-xs font-bold text-[#777777] dark:text-[#EEF4F8]">
          ملاحظة مطمئنة: سيتم حفظ آخر تقدمك ومستوياتك وإعداداتك تلقائيًا في السحابة (Firebase) ولن يُفقد أي شيء.
        </p>

        <div className="flex flex-wrap gap-2">
          <Button3D variant="danger" fullWidth disabled={busy} onClick={() => void handleConfirm()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
            نعم، تأكيد تسجيل الخروج
          </Button3D>
          <Button3D variant="secondary" fullWidth disabled={busy} onClick={onClose}>
            تراجع والبقاء مسجّلًا
          </Button3D>
        </div>
      </div>
    </Modal>
  );
};

export const DeleteAccountModal: React.FC<{
  open: boolean;
  onClose: () => void;
  username: string;
  onConfirmDelete: (password?: string, confirmUsername?: string) => Promise<void>;
}> = ({ open, onClose, username, onConfirmDelete }) => {
  const [confirmUsername, setConfirmUsername] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleClose = () => {
    if (busy) return;
    setConfirmUsername('');
    setAccepted(false);
    setError('');
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (confirmUsername.trim().toLowerCase() !== username.toLowerCase()) {
      setError(`يرجى كتابة اسم المستخدم (${username}) بشكل مطابق للتأكيد.`);
      return;
    }
    if (!accepted) {
      setError('يرجى الموافقة على تحذير الحذف النهائي أولًا.');
      return;
    }
    setBusy(true);
    try {
      await onConfirmDelete('', confirmUsername.trim().toLowerCase());
      setConfirmUsername('');
      setAccepted(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذر حذف الحساب.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={handleClose} title="حذف الحساب نهائيًا" maxWidthClass="max-w-md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="flex items-start gap-3 rounded-2xl border-2 border-[#FF4B4B]/50 bg-[#FFE5E5] p-3.5 text-sm font-bold text-[#A81E1E] dark:bg-[#3D1A1A] dark:text-[#FF9E9E]">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div className="space-y-1">
            <p className="font-black">تحذير خطير: لا يمكن التراجع عن حذف الحساب!</p>
            <p className="text-xs leading-relaxed">
              سيتم حذف حسابك، مستوياتك، نقاطك، إعداداتك، وبطاقة QR العامة نهائيًا من قاعدة البيانات السحابية (Firebase). قد يُطلب منك تأكيد الدخول عبر Google قبل إتمام الحذف.
            </p>
          </div>
        </div>

        <label className="block space-y-1 text-xs font-black text-[#3C3C3C] dark:text-white">
          <span>
            اكتب اسم المستخدم{' '}
            <strong className="font-en text-[#FF4B4B]" dir="ltr">
              {username}
            </strong>{' '}
            للتأكيد
          </span>
          <input
            type="text"
            dir="ltr"
            value={confirmUsername}
            onChange={(e) => setConfirmUsername(e.target.value)}
            placeholder={username}
            autoComplete="off"
            className="font-en w-full rounded-xl border-2 border-[#E5E5E5] bg-white px-3 py-2.5 text-sm font-bold text-[#3C3C3C] outline-none focus:border-[#FF4B4B] dark:border-[#37464F] dark:bg-[#131F24] dark:text-white"
          />
        </label>

        <label className="flex items-start gap-2.5 text-xs font-bold text-[#3C3C3C] dark:text-white cursor-pointer">
          <input
            type="checkbox"
            checked={accepted}
            onChange={(e) => setAccepted(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-[#FF4B4B]"
          />
          <span>أدرك أن جميع بياناتي ومستوياتي ستُحذف نهائيًا ولا يمكن استعادتها.</span>
        </label>

        {error && (
          <p className="rounded-xl bg-[#FFE5E5] px-3 py-2 text-xs font-black text-[#A81E1E] dark:bg-[#3D1A1A] dark:text-[#FF9E9E]">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <Button3D type="submit" variant="danger" fullWidth disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            نعم، احذف حسابي نهائيًا
          </Button3D>
          <Button3D variant="secondary" fullWidth disabled={busy} onClick={handleClose}>
            إلغاء والاحتفاظ بالحساب
          </Button3D>
        </div>
      </form>
    </Modal>
  );
};
