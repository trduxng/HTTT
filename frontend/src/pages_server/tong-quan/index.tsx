import { useAuth } from "../../shared/auth";
import { EmptyState, PageHeader } from "../../shared/ui";

/** Tổng quan: PR-00b thay bằng 4 biến thể theo hồ sơ. */
export default function TongQuan() {
  const { me } = useAuth();
  return (
    <>
      <PageHeader tieuDe="Tổng quan" moTa={`Xin chào ${me?.hoTen}.`} />
      <EmptyState tieuDe="Trang Tổng quan làm ở PR-00b" moTa="Số liệu tóm tắt theo hồ sơ và liên kết sang màn của bước đang làm." />
    </>
  );
}
