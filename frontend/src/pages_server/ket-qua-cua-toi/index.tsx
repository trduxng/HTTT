import { useAuth } from "../../shared/auth";
import { EmptyState, PageHeader } from "../../shared/ui";

/** MC-5 Kết quả của tôi: PR-00b có bản đọc dữ liệu seed, PR-07 hoàn thiện. */
export default function KetQuaCuaToi() {
  const { me } = useAuth();
  return (
    <>
      <PageHeader tieuDe="Kết quả của tôi" moTa={`${me?.hoTen} · ${me?.maHV}`} />
      <EmptyState tieuDe="Chưa có kết quả" moTa="Kết quả hiện ở đây sau khi đợt kiểm tra được tính điểm và duyệt." />
    </>
  );
}
