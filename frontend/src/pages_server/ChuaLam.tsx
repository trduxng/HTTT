import { PageHeader, EmptyState } from "../shared/ui";

/** Màn chưa làm: hiện đúng bước sẽ làm ở PR nào để thực đơn vẫn dẫn được tới. */
export default function ChuaLam({ tieuDe, maBaoCao, pr, nguoi }: { tieuDe: string; maBaoCao?: string; pr: string; nguoi: string }) {
  return (
    <>
      <PageHeader tieuDe={tieuDe} maBaoCao={maBaoCao} />
      <EmptyState tieuDe="Màn này đang được xây dựng" moTa={`Làm ở ${pr} (${nguoi}). Thực đơn đã hiện đúng theo quyền của bạn.`} />
    </>
  );
}
