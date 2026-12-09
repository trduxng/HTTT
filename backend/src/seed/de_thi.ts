/**
 * Bộ 10 đề thi & đáp án kiểm tra Điều lệnh đội ngũ (dùng cho đối tượng học viên năm thứ 3).
 * Mỗi đề gồm đúng 2 câu, 4 ý (Câu 1: 2 ý = 4 điểm; Câu 2: 2 ý = 6 điểm) -> Tổng điểm tối đa mỗi đề = 10.0.
 */

export type MucDeThi = {
  maDT: string;
  maDe: string;
  tenDe: string;
  phan: "Câu 1" | "Câu 2";
  cauHoi: string;
  tenDT: string;
  khauLenh: string;
  yeuCauKyThuat: string;
  diemToiDa: number;
  thuTu: number;
};

export type DeThiSpec = {
  maDe: string;
  tenDe: string;
  cau1: string;
  cau2: string;
  muc: Array<{
    maDT: string;
    phan: "Câu 1" | "Câu 2";
    tenDT: string;
    khauLenh: string;
    yeuCauKyThuat: string;
    diemToiDa: number;
  }>;
};

export const DE_THI_MAU: DeThiSpec[] = [
  {
    maDe: "DE01",
    tenDe: "ĐỀ 01",
    cau1: "Câu hỏi 1: Quân nhân có các mối quan hệ nào? Trình bày mối quan hệ cấp trên, cấp dưới thuộc quyền và không thuộc quyền?",
    cau2: "Câu hỏi 2: Nêu ý nghĩa của động tác chào; thực hiện động tác chào cơ bản, nhìn bên phải (trái) chào, thôi chào khi đội mũ Kêpi (làm nhanh, làm chậm phân tích); Nêu những điểm chú ý?",
    muc: [
      {
        maDT: "DE01_1",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 1: Các mối quan hệ của quân nhân",
        khauLenh: "Trả lời lý thuyết (1 điểm)",
        yeuCauKyThuat:
          "Quân nhân có các mối quan hệ sau:\n- Quan hệ giữa quân nhân với quân nhân\n- Quan hệ khi quân nhân quan hệ với nhân dân\n- Quan hệ khi quân nhân quan hệ với người nước ngoài",
        diemToiDa: 1,
      },
      {
        maDT: "DE01_2",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 2: Quan hệ cấp trên, cấp dưới thuộc quyền và không thuộc quyền",
        khauLenh: "Trả lời lý thuyết (3 điểm)",
        yeuCauKyThuat:
          "- Quan hệ cấp trên, cấp dưới thuộc quyền là quan hệ giữa quân nhân giữ chức vụ chỉ huy một đơn vị nhất định với mọi quân nhân thuộc biên chế trong đơn vị đó. Người chỉ huy và chính uỷ, chính trị viên gần nhất là cấp trên trực tiếp.\n- Quan hệ cấp trên, cấp dưới không thuộc quyền là quan hệ giữa quân nhân có cấp bậc, chức vụ cao hơn với quân nhân có cấp bậc, chức vụ thấp hơn, nhưng không cùng biên chế trong một đơn vị nhất định.\n- Trường hợp nhiều quân nhân không biên chế trong cùng một tổ chức bộ đội nhất định, nhưng cùng thực hiện một nhiệm vụ trong một thời gian nhất định, thì quân nhân có chức vụ, cấp bậc cao hơn là chỉ huy.\n- Phó Tổng tham mưu trưởng, Phó chủ nhiệm Tổng cục Chính trị là cấp trên của mọi quân nhân cấp dưới và cơ quan, đơn vị trong toàn quân. Phó tham mưu trưởng, phó chủ nhiệm chính trị các cấp là cấp trên của mọi quân nhân cấp dưới và cơ quan, đơn vị thuộc quyền.",
        diemToiDa: 3,
      },
      {
        maDT: "DE01_3",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 1: Ý nghĩa động tác chào và những điểm cần chú ý",
        khauLenh: "Nêu ý nghĩa & điểm chú ý (2 điểm)",
        yeuCauKyThuat:
          "1. Ý nghĩa (1đ): Để biểu thị kỷ luật quân đội, thể hiện tinh thần đoàn kết, nếp sống văn minh, sự tôn trọng lẫn nhau giữa các quân nhân, với nhân dân và cán bộ ngoài quân đội.\n2. Những điểm cần chú ý (1đ):\n- Đưa tay chào thẳng, không đưa vòng, năm ngón khép sát nhau (nhất là ngón cái và ngón út).\n- Bàn tay và cánh tay dưới thành đường thẳng, lòng bàn tay không ngửa quá.\n- Đưa tay lên, bỏ tay xuống nhanh, mạnh, dứt khoát và chuẩn xác.\n- Không nghiêng đầu, không cười đùa, hút thuốc, liếc mắt; người ngay ngắn nghiêm túc.\n- Khi nhìn bên phải (trái) chào hoặc đổi hướng chào: Không xoay vai hoặc đưa tay theo vành mũ; vị trí ngón giữa trên vành mũ thay đổi.\n- Mang găng tay nghi lễ vẫn chào bình thường, khi bắt tay phải tháo găng tay ra.",
        diemToiDa: 2,
      },
      {
        maDT: "DE01_4",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 2: Thực hành làm nhanh & làm chậm phân tích động tác chào",
        khauLenh: '"Nhìn bên phải (trái) - CHÀO!" / "CHÀO!" / "THÔI!"',
        yeuCauKyThuat:
          'Khẩu lệnh:\n- Động tác chào: "Nhìn bên phải (trái) - CHÀO", có dự lệnh và động lệnh. Khi luyện tập cơ bản dùng khẩu lệnh: "CHÀO" không có dự lệnh.\n- Động tác thôi chào: "THÔI" chỉ có động lệnh.\na. Động tác chào, thôi chào cơ bản:\n- Động tác chào: Nghe dứt động lệnh "CHÀO" tay phải đưa lên theo đường gần nhất, đầu ngón tay giữa chạm vào bên phải vành lưỡi trai, năm ngón khép lại duỗi thẳng, lòng bàn tay úp xuống hơi chếch về trước, bàn tay và cánh tay dưới thành đường thẳng, cánh tay trên nâng lên ngang thân người. Đầu ngay ngắn mắt nhìn thẳng.\n- Động tác thôi chào: Nghe dứt "THÔI" tay phải đưa xuống theo đường gần nhất về tư thế đứng nghiêm.\nb. Động tác nhìn bên phải (trái) chào, thôi chào:\n- Chào: Đưa tay lên chào đồng thời đánh mặt lên 15° và quay mặt sang phải (trái) 45°.\n- Thôi chào: Đưa tay xuống đồng thời quay mặt về tư thế đứng nghiêm.\n- Thay đổi hướng chào: Từ 45° bên phải (trái) nhìn theo đối tượng đến chính giữa phía trước mặt dừng lại, tay không đưa theo vành mũ.',
        diemToiDa: 4,
      },
    ],
  },
  {
    maDe: "DE02",
    tenDe: "ĐỀ 02",
    cau1: 'Câu hỏi 1: Đồng chí trình bày nội dung "Chào hỏi" (điều 40 trong Điều lệnh quản lý bộ đội)?',
    cau2: 'Câu hỏi 2: Đồng chí nêu nội dung chào báo cáo cấp trên trực tiếp. Ở cương vị lớp trưởng, chào báo cáo đại đội trưởng đến kiểm tra lớp đang luyện tập Điều lệnh đội ngũ Bài: "Đi đều, đứng lại, đổi chân trong khi đi"?',
    muc: [
      {
        maDT: "DE02_1",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 1: Nguyên tắc chào hỏi khi gặp nhau (Điều 40)",
        khauLenh: "Trả lời lý thuyết (1 điểm)",
        yeuCauKyThuat: "Quân nhân phải chào khi gặp nhau. Cấp dưới phải chào cấp trên trước, người được chào phải chào đáp lễ.",
        diemToiDa: 1,
      },
      {
        maDT: "DE02_2",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 2: 10 trường hợp quân nhân chào bằng động tác",
        khauLenh: "Trả lời 10 trường hợp (3 điểm)",
        yeuCauKyThuat:
          "1. Quân nhân gặp nhau hoặc khi tiếp xúc với người ngoài quân đội và người nước ngoài;\n2. Gặp Quân kỳ trong đội ngũ;\n3. Dự lễ lúc chào Quốc kỳ;\n4. Mặc niệm;\n5. Báo cáo, nhận lệnh trước cấp trên và khi rời khỏi cấp trên;\n6. Gặp các đồng chí lãnh đạo Đảng, chính quyền;\n7. Nhận phần thưởng;\n8. Trước khi bắt tay đáp lễ cấp trên;\n9. Gặp linh cữu có đơn vị quân đội đi đưa;\n10. Khi được giới thiệu, trước và sau khi phát biểu lần đầu trên bục phát biểu trong hội nghị, khi giới thiệu chương trình và khi tham gia hoạt động văn hoá văn nghệ.",
        diemToiDa: 3,
      },
      {
        maDT: "DE02_3",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 1: Lý thuyết động tác và nội dung chào báo cáo cấp trên trực tiếp",
        khauLenh: "Nêu động tác & nội dung (3 điểm)",
        yeuCauKyThuat:
          'a. Động tác chào báo cáo: Đến trước mặt cấp trên cách 3 đến 5 bước, đứng nghiêm, giơ tay chào, khi cấp trên chào đáp lễ xong mới báo cáo (trong khi báo cáo vẫn để tay chào). Báo cáo xong phải nói "HẾT" đồng thời bỏ tay xuống và đứng nghiêm chờ chỉ thị.\nb. Nội dung báo cáo đối với cấp trên trực tiếp: Chỉ báo cáo theo chức vụ của cấp trên và nội dung công việc. Không giới thiệu họ tên, chức vụ, đơn vị của mình.\nSau khi cấp trên chỉ thị xong phải trả lời "Rõ", nếu chưa rõ phải hỏi lại; khi cấp trên nói "ĐƯỢC" không trả lời rõ; chào trước khi rời vị trí báo cáo, cấp trên chào đáp lễ xong mới bỏ tay xuống quay về hướng định đi, đi đều hoặc chạy đều về vị trí (nếu quay đằng sau thì bước qua phải hoặc trái một bước trước khi quay).',
        diemToiDa: 3,
      },
      {
        maDT: "DE02_4",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 2: Thực hành lớp trưởng chào báo cáo Đại đội trưởng",
        khauLenh: '"Báo cáo đồng chí Đại đội trưởng, ... - HẾT"',
        yeuCauKyThuat:
          '“Báo cáo đồng chí Đại đội trưởng, tôi đang duy trì lớp luyện tập Điều lệnh đội ngũ từng người không có súng; bài: Đi đều, đứng lại, đổi chân trong khi đi, quân số 15 đồng chí - HẾT”.',
        diemToiDa: 3,
      },
    ],
  },
  {
    maDe: "DE03",
    tenDe: "ĐỀ 03",
    cau1: 'Câu hỏi 1: Đồng chí trình bày nội dung "Phong cách quân nhân" (điều 36 trong Điều lệnh quản lý bộ đội)?',
    cau2: "Câu hỏi 2: Nêu ý nghĩa của động tác quay tại chỗ; thực hiện động tác quay bên phải, quay đằng sau qua 3 bước (làm nhanh, làm chậm phân tích, làm tổng hợp); Nêu những điểm chú ý?",
    muc: [
      {
        maDT: "DE03_1",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 1: Phẩm chất, kỷ luật và lễ tiết trang phục (Điều 36)",
        khauLenh: "Trả lời lý thuyết (2 điểm)",
        yeuCauKyThuat:
          "- Giữ gìn phẩm chất đạo đức cách mạng, tuân theo yêu cầu sinh hoạt xã hội; kính trọng người già, yêu mến trẻ em, tôn trọng phụ nữ.\n- Có ý thức tổ chức kỷ luật, đoàn kết, tương trợ, nếp sống văn minh lành mạnh, thái độ hoà nhã, khiêm tốn, tự chủ, tự trọng.\n- Mặc quân phục đúng quy định, không viết vẽ lên quân phục.\n- Đầu tóc gọn gàng, không xăm chàm, chỉ nhuộm tóc màu đen; nam cắt ngắn tóc mai/gáy, không để râu; nữ búi tóc gọn sau gáy trong túi lưới đen.",
        diemToiDa: 2,
      },
      {
        maDT: "DE03_2",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 2: Tư thế đi đứng, chấp hành pháp luật và điều cấm (Điều 36)",
        khauLenh: "Trả lời lý thuyết (2 điểm)",
        yeuCauKyThuat:
          "- Đi, đứng giữ đúng tư thế, tác phong quân nhân; đi tập thể thành đội ngũ, có người chỉ huy.\n- Gương mẫu chấp hành pháp luật Nhà nước và quy tắc sinh hoạt xã hội.\n- Cấm uống rượu, bia khi thực hiện nhiệm vụ; uống say mọi lúc mọi nơi; hút thuốc lá nơi công cộng; mua bán tàng trữ sử dụng chất kích thích, chất gây nghiện.",
        diemToiDa: 2,
      },
      {
        maDT: "DE03_3",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 1: Ý nghĩa động tác quay tại chỗ và những điểm cần chú ý",
        khauLenh: "Nêu ý nghĩa & điểm chú ý (2 điểm)",
        yeuCauKyThuat:
          "1. Ý nghĩa (1đ): Để đổi hướng được chính xác, thống nhất, giữ được đội ngũ.\n2. Những điểm cần chú ý (1đ):\n- Khi nghe dự lệnh người không chuẩn bị lấy đà trước để quay.\n- Khi đưa chân phải (trái) lên không đưa ngang để đập gót.\n- Quay sang hướng mới sức nặng dồn vào chân trụ, chân trụ và thân thẳng, chân còn lại đứng bằng mũi bàn chân.\n- Khi quay, hai tay giữ như khi đứng nghiêm, người không nghiêng ngả.",
        diemToiDa: 2,
      },
      {
        maDT: "DE03_4",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 2: Thực hành quay bên phải, quay đằng sau qua 3 bước",
        khauLenh: '"Bên phải - QUAY!" / "Đằng sau - QUAY!"',
        yeuCauKyThuat:
          'Thực hiện qua 3 bước (làm nhanh, làm chậm phân tích, làm tổng hợp):\nĐộng tác quay bên phải:\n- Khẩu lệnh: "Bên phải - QUAY" ("Bên phải" dự lệnh, "QUAY" động lệnh).\n- Cử động 1: Thân trên giữ ngay ngắn, hai gối thẳng tự nhiên, lấy gót chân phải và mũi bàn chân trái làm trụ phối hợp đà xoay quay toàn thân sang phải 90°, sức nặng dồn vào chân phải.\n- Cử động 2: Đưa chân trái lên thành tư thế đứng nghiêm.\nQuay đằng sau: lấy gót chân trái và mũi bàn chân phải làm trụ quay sang trái về sau 180°, đưa chân phải lên đứng nghiêm.',
        diemToiDa: 4,
      },
    ],
  },
  {
    maDe: "DE04",
    tenDe: "ĐỀ 04",
    cau1: 'Câu hỏi 1: Đồng chí trình bày nội dung qui định "Đến gặp cấp trên" (điều 39 trong Điều lệnh quản lý bộ đội)?',
    cau2: "Câu hỏi 2: Nêu ý nghĩa (trường hợp vận dụng) của động tác đi đều, đứng lại; đổi chân trong khi đi; thực hiện động tác qua 3 bước (làm nhanh, làm chậm phân tích, làm tổng hợp); nêu những điểm chú ý?",
    muc: [
      {
        maDT: "DE04_1",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 1: Quy định đối với quân nhân khi đến gặp cấp trên (Điều 39)",
        khauLenh: "Trả lời lý thuyết (2 điểm)",
        yeuCauKyThuat:
          "Quân nhân đến gặp cấp trên phải chào, báo cáo xin phép gặp, khi được phép của cấp trên mới được gặp. Trước khi ra về phải chào cấp trên. Khi đến gặp cấp trên ở phòng làm việc, nếu đóng cửa thì trước khi vào phải gõ cửa, khi được phép mới vào.",
        diemToiDa: 2,
      },
      {
        maDT: "DE04_2",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 2: Trách nhiệm của cấp trên khi cấp dưới đề nghị gặp (Điều 39)",
        khauLenh: "Trả lời lý thuyết (2 điểm)",
        yeuCauKyThuat:
          "Khi quân nhân cấp dưới đề nghị gặp, cấp trên phải thu xếp thời gian để sớm gặp quân nhân đó. Nếu chưa gặp được phải báo cho quân nhân đó rõ lý do hoặc hẹn gặp vào thời gian khác, do mình quy định.",
        diemToiDa: 2,
      },
      {
        maDT: "DE04_3",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 1: Ý nghĩa đi đều, đứng lại, đổi chân và những điểm cần chú ý",
        khauLenh: "Nêu ý nghĩa & điểm chú ý (2 điểm)",
        yeuCauKyThuat:
          "1. Ý nghĩa (1đ): Thực hiện khi di chuyển đội hình, di chuyển vị trí có trật tự biểu hiện sự thống nhất, hùng mạnh, trang nghiêm của Quân đội.\n2. Những điểm cần chú ý (1đ):\n- Khi đi đều: đánh tay trước đúng độ cao/góc độ có độ dừng; tay sau thẳng tự nhiên; giữ đúng độ dài 75cm và tốc độ 106 bước/phút; người ngay ngắn, mắt nhìn thẳng.\n- Khi đổi chân: sai nhịp phải đổi ngay; không nhảy cò, không kéo rê chân; tay chân phối hợp nhịp nhàng.",
        diemToiDa: 2,
      },
      {
        maDT: "DE04_4",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 2: Thực hành đi đều, đứng lại, đổi chân qua 3 bước",
        khauLenh: '"Đi đều - BƯỚC!" / "Đứng lại - ĐỨNG!"',
        yeuCauKyThuat:
          'Thực hiện qua 3 bước (làm nhanh, làm chậm phân tích, làm tổng hợp):\na. Đi đều ("Đi đều - BƯỚC"): Cử động 1 chân trái bước lên 75 cm đặt gót rồi cả bàn chân, tay phải đánh ra trước cánh tay trên hợp thân 60°, cánh tay dưới song song mặt đất cách thân 20 cm có độ dừng, nắm tay úp, khớp 3 ngón trỏ ngang mép dưới thẳng cúc túi áo ngực trái; tay trái đánh sau 45°. Cử động 2 chân phải bước 75 cm, tay trái trước, tay phải sau; tốc độ 106 bước/phút.\nb. Đứng lại ("Đứng lại - ĐỨNG" rơi chân phải): Cử động 1 chân trái bước 1 bước bàn chân chếch trái 22,5°; Cử động 2 chân phải đưa lên ngang chân trái chếch phải 22,5°, hai tay về đứng nghiêm.\nc. Đổi chân trong khi đi (3 cử động): Cử động 1 chân trái bước 1 bước; Cử động 2 chân phải bước bước đệm sau gót chân trái, mũi chân phải làm trụ, chân trái bước nhanh về trước (tay phải trước, tay trái sau); Cử động 3 chân phải bước lên phối hợp đánh tay đi đều.',
        diemToiDa: 4,
      },
    ],
  },
  {
    maDe: "DE05",
    tenDe: "ĐỀ 05",
    cau1: "Câu hỏi 1: Đồng chí nêu các loại trang phục trong quân đội, mang mặc trang phục theo từng mùa được qui định như thế nào?",
    cau2: "Câu hỏi 2: Đồng chí thực hiện qua 3 bước (làm nhanh, làm chậm phân tích, làm tổng hợp) động tác giậm chân, đang giậm chân chuyển thành đi đều và ngược lại; nêu những điểm chú ý?",
    muc: [
      {
        maDT: "DE05_1",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 1: Các loại trang phục quân đội",
        khauLenh: "Liệt kê 5 loại trang phục (1 điểm)",
        yeuCauKyThuat:
          "- Quân phục dự lễ.\n- Quân phục thường dùng.\n- Quân phục dã chiến.\n- Quân phục nghiệp vụ.\n- Trang phục công tác.",
        diemToiDa: 1,
      },
      {
        maDT: "DE05_2",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 2: Quy định mang mặc trang phục theo từng mùa (Điều 43)",
        khauLenh: "Trả lời lý thuyết (3 điểm)",
        yeuCauKyThuat:
          "- Quân nhân mặc quân phục từng mùa theo quy định thời gian làm việc mùa nóng và mùa lạnh. Căn cứ thời tiết và sức khỏe, được mặc quân phục cả hai mùa trước và sau 15 ngày so với thời gian quy định. Khi sinh hoạt tập trung phải mặc quân phục thống nhất.\n- Các đơn vị đóng quân từ đèo Hải Vân trở vào phía Nam căn cứ thời tiết cụ thể từng nơi để mặc phù hợp, do người chỉ huy từ cấp sư đoàn và tương đương trở lên quy định thống nhất.",
        diemToiDa: 3,
      },
      {
        maDT: "DE05_3",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 1: Làm nhanh & những điểm cần chú ý khi giậm chân, chuyển đi đều",
        khauLenh: '"Giậm chân - GIẬM!" / "Đi đều - BƯỚC!" (2 điểm)',
        yeuCauKyThuat:
          "1. Thực hiện bước làm nhanh động tác giậm chân tại chỗ, chuyển sang đi đều và đi đều chuyển sang giậm chân.\n2. Những điểm cần chú ý:\n- Nhấc chân đều đặn, mũi bàn chân cách mặt đất 30cm, đặt mũi bàn chân trước rồi hạ cả bàn chân.\n- Đánh tay đúng quy định như đi đều; người ngay ngắn, mắt nhìn thẳng, chuyển bước đúng vào chân trái sau động lệnh rơi vào chân phải.",
        diemToiDa: 2,
      },
      {
        maDT: "DE05_4",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 2: Làm chậm phân tích & làm tổng hợp giậm chân, chuyển đi đều",
        khauLenh: '"Đi đều - BƯỚC!" / "Giậm chân - GIẬM!" (rơi chân phải)',
        yeuCauKyThuat:
          '1. Giậm chân chuyển sang đi đều ("Đi đều - BƯỚC", dự lệnh và động lệnh rơi vào chân phải): Đang giậm chân, nghe dứt động lệnh "BƯỚC", chân trái bước lên chuyển thành đi đều.\n2. Đi đều chuyển sang giậm chân ("Giậm chân - GIẬM", rơi vào chân phải): Đang đi đều, nghe dứt động lệnh "GIẬM", chân trái bước lên một bước rồi dừng lại, chân phải nhấc lên mũi bàn chân cách mặt đất 30cm rồi đặt xuống (vẫn đánh tay như đi đều), chân trái nhấc lên đặt xuống, phối hợp nhịp nhàng giậm chân tại chỗ.\n3. Làm tổng hợp liên hoàn thuần thục.',
        diemToiDa: 4,
      },
    ],
  },
  {
    maDe: "DE06",
    tenDe: "ĐỀ 06",
    cau1: "Câu hỏi 1: Đồng chí nêu các chế độ làm việc và sinh hoạt trong ngày của quân nhân. Phân tích chế độ điểm danh, điểm quân số?",
    cau2: "Câu hỏi 2: Nêu ý nghĩa động tác đi nghiêm, đứng lại; thực hiện động tác đi nghiêm, đứng lại qua 3 bước (làm nhanh, làm chậm phân tích, làm tổng hợp); Nêu những điểm chú ý?",
    muc: [
      {
        maDT: "DE06_1",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 1: 11 chế độ làm việc và sinh hoạt trong ngày",
        khauLenh: "Nêu đủ 11 chế độ (1 điểm)",
        yeuCauKyThuat:
          "1. Treo quốc kỳ. 2. Thức dậy. 3. Thể dục sáng. 4. Kiểm tra sáng. 5. Học tập. 6. Ăn uống. 7. Bảo quản vũ khí, khí tài, trang bị. 8. Thể thao, tăng gia sản xuất. 9. Đọc báo, nghe tin. 10. Điểm danh, điểm quân số. 11. Ngủ, nghỉ.",
        diemToiDa: 1,
      },
      {
        maDT: "DE06_2",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 2: Phân tích chế độ điểm danh, điểm quân số",
        khauLenh: "Trả lời lý thuyết (3 điểm)",
        yeuCauKyThuat:
          "- Thực hiện hàng ngày trước giờ ngủ nhằm quản lý chặt chẽ quân số, bảo đảm sẵn sàng chiến đấu.\n+ Trung đội: 1 tuần điểm danh 2 lần, các tối khác điểm quân số; Đại đội: 1 tuần điểm danh 1 lần; Chỉ huy tiểu đoàn mỗi tuần dự điểm danh 1 đại đội. Thời gian không quá 30 phút; cấp nào chỉ huy cấp đó trực tiếp tiến hành.\n- Tổ chức thực hiện: Tập hợp đội ngũ, trang phục đúng quy định.\n+ Điểm danh: đọc cấp bậc, họ tên từng quân nhân -> trả lời 'Có'; vắng -> chỉ huy trực tiếp báo 'Vắng mặt' kèm lý do; xong nhận xét và phổ biến công tác ngày mai.\n+ Điểm quân số: không gọi tên, chỉ huy trực tiếp kiểm tra quân số rồi báo cáo theo hệ thống tổ chức lên chỉ huy điểm quân số (có thể kiểm tra lại).",
        diemToiDa: 3,
      },
      {
        maDT: "DE06_3",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 1: Ý nghĩa động tác đi nghiêm, đứng lại và những điểm cần chú ý",
        khauLenh: "Nêu ý nghĩa & điểm chú ý (2 điểm)",
        yeuCauKyThuat:
          "1. Ý nghĩa (1đ): Thực hiện khi duyệt đội ngũ, duyệt binh, diễu binh, làm nhiệm vụ tiêu binh danh dự, biểu thị phong cách quân nhân hùng mạnh, trang nghiêm, thống nhất của quân đội chính quy.\n2. Những điểm cần chú ý (1đ):\n- Bước chân lên đầu gối thẳng, không vung chân; mũi bàn chân không chếch lên hay chếch trái/phải.\n- Đặt mạnh cả bàn chân xuống đất (không nện gót hay mũi chân).\n- Người ngay ngắn, nghiêm trang, mắt nhìn thẳng.\n- Tay gập vuông góc, cánh tay trên hợp thân góc 80°, cánh tay dưới song song mặt đất.",
        diemToiDa: 2,
      },
      {
        maDT: "DE06_4",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 2: Thực hành đi nghiêm, đứng lại qua 3 bước",
        khauLenh: '"Đi nghiêm - BƯỚC!" / "Đứng lại - ĐỨNG!"',
        yeuCauKyThuat:
          'Thực hiện qua 3 bước (làm nhanh, làm chậm phân tích, làm tổng hợp):\nĐi nghiêm ("Đi nghiêm - BƯỚC"):\n- Cử động 1: Chân trái bước lên đầu gối thẳng, bàn chân song song mặt đất cách 30cm rồi đặt mạnh cả bàn chân xuống đất, sức nặng dồn chân trái, thân trên đứng nghiêm; tay phải đánh trước cánh tay trên hợp thân 80°, cánh tay dưới song song mặt đất cách thân 20cm có độ dừng, mép dưới nắm tay ngang mép trên túi áo ngực trái, khớp 3 ngón trỏ thẳng cúc túi; tay trái đánh sau hết cỡ thẳng sát thân.\n- Cử động 2: Chân phải bước lên như chân trái, tay trái đánh trước, tay phải đánh sau; tốc độ 106 bước/phút.\nĐứng lại ("Đứng lại - ĐỨNG" rơi chân phải): Cử động 1 chân trái bước 1 bước chếch trái 22,5°; Cử động 2 chân phải ngang chân trái chếch phải 22,5°, hai tay về đứng nghiêm.',
        diemToiDa: 4,
      },
    ],
  },
  {
    maDe: "DE07",
    tenDe: "ĐỀ 07",
    cau1: "Câu hỏi 1: Đồng chí trình bày nội dung qui định về trực ban nội vụ đơn vị (điều 68 trong Điều lệnh quản lý bộ đội)?",
    cau2: "Câu hỏi 2: Nêu ý nghĩa động tác đi đều chuyển thành đi nghiêm chào và thôi chào; thực hiện động tác qua 3 bước (làm nhanh, làm chậm phân tích, làm tổng hợp); Nêu những điểm chú ý?",
    muc: [
      {
        maDT: "DE07_1",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 1: Đối tượng đảm nhiệm trực ban nội vụ tiểu đoàn",
        khauLenh: "Trả lời lý thuyết (1 điểm)",
        yeuCauKyThuat: "Trực ban nội vụ tiểu đoàn do sĩ quan trong tiểu đoàn từ trung đội trưởng đến phó đại đội trưởng và chính trị viên phó đại đội luân phiên đảm nhiệm.",
        diemToiDa: 1,
      },
      {
        maDT: "DE07_2",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 2: 7 chức trách của trực ban nội vụ ở đơn vị (Điều 68)",
        khauLenh: "Trả lời 7 chức trách (3 điểm)",
        yeuCauKyThuat:
          "- Nắm vững lịch công tác hằng ngày các phân đội, chuyển kịp thời mệnh lệnh/chỉ thị của người chỉ huy.\n- Phát hiệu lệnh thời gian làm việc, đôn đốc hoạt động theo thời gian biểu.\n- Duy trì trật tự nội vụ, nhắc nhở trang phục, lễ tiết, tác phong, vệ sinh, phòng gian giữ bí mật, an toàn; kiểm tra trực ban khu trang bị kỹ thuật, nghiệp vụ, phân đội canh phòng.\n- Nắm tình hình quân số, vũ khí trang bị, báo cáo chỉ huy & trực ban cấp trên; tiếp đón, hướng dẫn khách.\n- Khi cháy nổ, thiên tai, thảm họa, tai nạn, việc bất trắc: phát lệnh báo động nhanh chóng và báo cáo ngay.\n- Kiểm tra bảo đảm ăn uống trong ngày, đôn đốc quân y chăm sóc người đau ốm tại trại.\n- Ghi nhật ký trực ban theo mẫu quy định để bàn giao cho trực ban mới.",
        diemToiDa: 3,
      },
      {
        maDT: "DE07_3",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 1: Ý nghĩa đi đều chuyển đi nghiêm chào và những điểm cần chú ý",
        khauLenh: "Nêu ý nghĩa & điểm chú ý (2 điểm)",
        yeuCauKyThuat:
          "1. Ý nghĩa (1đ): Thực hiện khi duyệt đội ngũ, duyệt binh, diễu binh... để biểu thị phong cách quân nhân hùng mạnh, trang nghiêm, thống nhất của quân đội chính quy.\n2. Những điểm cần chú ý (1đ):\n- Chuyển bước đúng động tác, không bước quá dài hoặc ngắn lại, không tăng hoặc giảm tốc độ.\n- Chuyển bước phải đúng vào chân trái (bước thứ 2); luyện tập 3 kết hợp mặt, chân, tay thật ăn khớp, nhịp nhàng, thống nhất.",
        diemToiDa: 2,
      },
      {
        maDT: "DE07_4",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 2: Thực hành đi đều chuyển đi nghiêm chào & thôi chào qua 3 bước",
        khauLenh: '"Nhìn bên phải (trái) - CHÀO!" / "Đi đều - BƯỚC!" (rơi chân trái)',
        yeuCauKyThuat:
          'Thực hiện qua 3 bước (làm nhanh, làm chậm phân tích, làm tổng hợp):\n1. Đi đều chuyển thành đi nghiêm nhìn bên phải (trái) chào ("Nhìn bên phải (trái) - CHÀO" rơi vào chân trái):\n- Cử động 1: Chân phải bước, chân trái bước bước 1 (vẫn đi đều), chân trái vừa chạm đất đánh mặt lên 15° (tập thể hô "Một").\n- Cử động 2: Chân phải bước, chân trái bước bước 2 chuyển thành đi nghiêm, chạm đất đồng thời quay mặt sang phải (trái) 45° chào (khối trưởng giơ tay chào; tập thể hô "Hai").\n2. Đi nghiêm chào chuyển thành đi đều thôi chào ("Đi đều - BƯỚC" rơi vào chân trái):\n- Cử động 1: Chân phải bước, chân trái bước bước 1 (vẫn đi nghiêm) chạm đất quay mặt về trước.\n- Cử động 2: Chân phải bước, chân trái bước bước 2 chuyển đi đều, chạm đất đánh mặt xuống 15° (khối trưởng bỏ tay thôi chào).',
        diemToiDa: 4,
      },
    ],
  },
  {
    maDe: "DE08",
    tenDe: "ĐỀ 08",
    cau1: "Câu hỏi 1: Đồng chí trình bày nội dung qui định về trực ban nội vụ cơ quan (điều 69 trong Điều lệnh quản lý bộ đội)?",
    cau2: "Câu hỏi 2: Nêu ý nghĩa (trường hợp vận dụng) của động tác đi đều, đứng lại; đổi chân trong khi đi; thực hiện động tác qua 3 bước (làm nhanh, làm chậm phân tích, làm tổng hợp); nêu những điểm chú ý?",
    muc: [
      {
        maDT: "DE08_1",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 1: Đối tượng đảm nhiệm trực ban nội vụ cơ quan",
        khauLenh: "Trả lời lý thuyết (1 điểm)",
        yeuCauKyThuat: "Trực ban nội vụ cơ quan do người chỉ huy cơ quan chỉ định sĩ quan và quân nhân chuyên nghiệp thuộc quyền luân phiên đảm nhiệm.",
        diemToiDa: 1,
      },
      {
        maDT: "DE08_2",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 2: 6 chức trách trực ban nội vụ cơ quan (Điều 69)",
        khauLenh: "Trả lời 6 chức trách (3 điểm)",
        yeuCauKyThuat:
          "- Đôn đốc nhắc nhở chấp hành trật tự nội vụ, lễ tiết tác phong, thời gian làm việc, phòng gian giữ bí mật, an toàn cơ quan.\n- Tiếp nhận và chuyển giao công điện thông báo đến các đơn vị, cơ quan; làm xong báo cáo người chỉ huy.\n- Nắm tình hình quân số, việc đột xuất trong ngày báo cáo chỉ huy cơ quan.\n- Kiểm tra việc canh phòng bảo vệ cơ quan (nếu đóng quân riêng lẻ).\n- Khi cháy nổ, thiên tai, thảm họa, tai nạn, việc bất trắc: báo cáo ngay người chỉ huy và áp dụng mọi biện pháp hạn chế thấp nhất thiệt hại về người, tài liệu, tài sản.\n- Tổng hợp tình hình cơ quan theo mẫu quy định để bàn giao trực ban mới.",
        diemToiDa: 3,
      },
      {
        maDT: "DE08_3",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 1: Ý nghĩa đi đều, đứng lại, đổi chân và những điểm cần chú ý",
        khauLenh: "Nêu ý nghĩa & điểm chú ý (2 điểm)",
        yeuCauKyThuat:
          "1. Ý nghĩa (1đ): Thực hiện khi di chuyển đội hình, di chuyển vị trí có trật tự biểu hiện sự thống nhất, hùng mạnh, trang nghiêm của Quân đội.\n2. Những điểm cần chú ý (1đ):\n- Đi đều: giữ đúng độ cao tay, góc độ, độ dừng; giữ đúng cự ly 75cm và tốc độ 106 bước/phút; người ngay ngắn, mắt nhìn thẳng.\n- Đổi chân: sai nhịp đổi ngay; không nhảy cò, không kéo rê chân; tay chân phối hợp nhịp nhàng.",
        diemToiDa: 2,
      },
      {
        maDT: "DE08_4",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 2: Thực hành đi đều, đứng lại, đổi chân qua 3 bước",
        khauLenh: '"Đi đều - BƯỚC!" / "Đứng lại - ĐỨNG!"',
        yeuCauKyThuat:
          'Thực hiện qua 3 bước (làm nhanh, làm chậm phân tích, làm tổng hợp):\na. Đi đều ("Đi đều - BƯỚC"): Bước 75 cm, tay trước 60° ngang mép dưới cúc túi áo ngực (cách thân 20cm có độ dừng), tay sau 45°, tốc độ 106 bước/phút.\nb. Đứng lại ("Đứng lại - ĐỨNG" rơi chân phải): Chân trái bước 1 bước (chếch 22,5°), chân phải ngang chân trái (chếch 22,5°), hai tay về đứng nghiêm.\nc. Đổi chân khi đi (3 cử động): Cử động 1 chân trái bước 1 bước; Cử động 2 chân phải bước bước đệm sau gót chân trái, mũi chân phải trụ, chân trái bước nhanh về trước (tay phải trước, tay trái sau); Cử động 3 chân phải bước lên đi đều.',
        diemToiDa: 4,
      },
    ],
  },
  {
    maDe: "DE09",
    tenDe: "ĐỀ 09",
    cau1: "Câu hỏi 1: Đồng chí nêu các chế độ làm việc và sinh hoạt trong ngày của quân nhân. Phân tích chế độ điểm danh, điểm quân số?",
    cau2: 'Câu hỏi 2: Đồng chí nêu nội dung chào báo cáo cấp trên không trực tiếp. Ở cương vị lớp trưởng, chào báo cáo tiểu đoàn trưởng đến kiểm tra lớp đang luyện tập Điều lệnh đội ngũ Bài: "Đi nghiêm, đứng lại"?',
    muc: [
      {
        maDT: "DE09_1",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 1: 11 chế độ làm việc và sinh hoạt trong ngày",
        khauLenh: "Nêu đủ 11 chế độ (1 điểm)",
        yeuCauKyThuat:
          "1. Treo quốc kỳ. 2. Thức dậy. 3. Thể dục sáng. 4. Kiểm tra sáng. 5. Học tập. 6. Ăn uống. 7. Bảo quản vũ khí, khí tài, trang bị. 8. Thể thao, tăng gia sản xuất. 9. Đọc báo, nghe tin. 10. Điểm danh, điểm quân số. 11. Ngủ, nghỉ.",
        diemToiDa: 1,
      },
      {
        maDT: "DE09_2",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 2: Phân tích chế độ điểm danh, điểm quân số",
        khauLenh: "Trả lời lý thuyết (3 điểm)",
        yeuCauKyThuat:
          "- Điểm danh, điểm quân số hàng ngày trước giờ ngủ (Trung đội: 2 lần/tuần điểm danh; Đại đội: 1 lần/tuần; Tiểu đoàn dự 1 đại đội/tuần; thời gian ≤ 30 phút).\n- Tập hợp đội ngũ, trang phục đúng quy định; đọc cấp bậc họ tên -> trả lời 'Có', vắng -> báo 'Vắng mặt' + lý do; nhận xét và phổ biến công tác ngày hôm sau. Điểm quân số không gọi tên, báo cáo theo hệ thống.",
        diemToiDa: 3,
      },
      {
        maDT: "DE09_3",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 1: Lý thuyết chào báo cáo cấp trên không trực tiếp",
        khauLenh: "Nêu động tác & nội dung (3 điểm)",
        yeuCauKyThuat:
          'a. Động tác chào báo cáo: Cách 3–5 bước đứng nghiêm giơ tay chào, cấp trên đáp lễ xong mới báo cáo (giữ tay chào). Báo cáo xong nói "HẾT" đồng thời bỏ tay xuống đứng nghiêm chờ chỉ thị.\nb. Nội dung báo cáo cấp trên không trực tiếp: Giới thiệu đầy đủ họ tên, chức vụ, đơn vị (phiên hiệu cấp mình và trên một cấp), báo cáo theo chức vụ của cấp trên (không biết chức vụ thì báo cáo theo cấp bậc).\nSau khi cấp trên chỉ thị xong trả lời "Rõ" (chưa rõ hỏi lại; cấp trên nói "ĐƯỢC" thì không trả lời rõ), chào trước khi rời vị trí, cấp trên đáp lễ xong mới bỏ tay xuống quay về hướng định đi.',
        diemToiDa: 3,
      },
      {
        maDT: "DE09_4",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 2: Thực hành lớp trưởng chào báo cáo Tiểu đoàn trưởng",
        khauLenh: '"Tôi ..., Lớp trưởng lớp ..., đại đội ..., báo cáo đồng chí Tiểu đoàn trưởng ... - HẾT"',
        yeuCauKyThuat:
          '“Tôi Nguyễn Văn A; Lớp trưởng lớp Vũ khí 1, đại đội 344, báo cáo đồng chí Tiểu đoàn trưởng, tôi đang duy trì lớp luyện tập Điều lệnh đội ngũ từng người không có súng; Bài Đi nghiêm, đứng lại. Quân số 15 đồng chí - HẾT”.',
        diemToiDa: 3,
      },
    ],
  },
  {
    maDe: "DE10",
    tenDe: "ĐỀ 10",
    cau1: "Câu hỏi 1: Đồng chí trình bày nội dung qui định về trực ban nội vụ đơn vị (điều 68 trong Điều lệnh quản lý bộ đội)?",
    cau2: "Câu hỏi 2: Nêu ý nghĩa động tác đi đều chuyển thành đi nghiêm chào và thôi chào; thực hiện động tác qua 3 bước (làm nhanh, làm chậm phân tích, làm tổng hợp); Nêu những điểm chú ý?",
    muc: [
      {
        maDT: "DE10_1",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 1: Đối tượng đảm nhiệm trực ban nội vụ tiểu đoàn",
        khauLenh: "Trả lời lý thuyết (1 điểm)",
        yeuCauKyThuat: "Trực ban nội vụ tiểu đoàn do sĩ quan trong tiểu đoàn từ trung đội trưởng đến phó đại đội trưởng và chính trị viên phó đại đội luân phiên đảm nhiệm.",
        diemToiDa: 1,
      },
      {
        maDT: "DE10_2",
        phan: "Câu 1",
        tenDT: "Câu 1 · Ý 2: 7 chức trách của trực ban nội vụ ở đơn vị (Điều 68)",
        khauLenh: "Trả lời 7 chức trách (3 điểm)",
        yeuCauKyThuat:
          "- Nắm vững lịch công tác hằng ngày các phân đội, chuyển kịp thời mệnh lệnh/chỉ thị của người chỉ huy.\n- Phát hiệu lệnh thời gian làm việc, đôn đốc hoạt động theo thời gian biểu.\n- Duy trì trật tự nội vụ, nhắc nhở trang phục, lễ tiết, tác phong, vệ sinh, phòng gian giữ bí mật, an toàn; kiểm tra trực ban khu trang bị kỹ thuật, nghiệp vụ, phân đội canh phòng.\n- Nắm tình hình quân số, vũ khí trang bị, báo cáo chỉ huy & trực ban cấp trên; tiếp đón, hướng dẫn khách.\n- Khi cháy nổ, thiên tai, thảm họa, tai nạn, việc bất trắc: phát lệnh báo động nhanh chóng và báo cáo ngay.\n- Kiểm tra bảo đảm ăn uống trong ngày, đôn đốc quân y chăm sóc người đau ốm tại trại.\n- Ghi nhật ký trực ban theo mẫu quy định để bàn giao cho trực ban mới.",
        diemToiDa: 3,
      },
      {
        maDT: "DE10_3",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 1: Ý nghĩa đi đều chuyển đi nghiêm chào và những điểm cần chú ý",
        khauLenh: "Nêu ý nghĩa & điểm chú ý (2 điểm)",
        yeuCauKyThuat:
          "1. Ý nghĩa (1đ): Thực hiện khi duyệt đội ngũ, duyệt binh, diễu binh... để biểu thị phong cách quân nhân hùng mạnh, trang nghiêm, thống nhất của quân đội chính quy.\n2. Những điểm cần chú ý (1đ):\n- Chuyển bước đúng động tác, không bước quá dài hoặc ngắn lại, không tăng hoặc giảm tốc độ.\n- Chuyển bước phải đúng vào chân trái (bước thứ 2); luyện tập 3 kết hợp mặt, chân, tay thật ăn khớp, nhịp nhàng, thống nhất.",
        diemToiDa: 2,
      },
      {
        maDT: "DE10_4",
        phan: "Câu 2",
        tenDT: "Câu 2 · Ý 2: Thực hành đi đều chuyển đi nghiêm chào & thôi chào qua 3 bước",
        khauLenh: '"Nhìn bên phải (trái) - CHÀO!" / "Đi đều - BƯỚC!" (rơi chân trái)',
        yeuCauKyThuat:
          'Thực hiện qua 3 bước (làm nhanh, làm chậm phân tích, làm tổng hợp):\n1. Đi đều chuyển thành đi nghiêm nhìn bên phải (trái) chào ("Nhìn bên phải (trái) - CHÀO" rơi vào chân trái): Cử động 1 chân phải rồi chân trái bước bước 1 (đi đều) đánh mặt lên 15°; Cử động 2 chân phải rồi chân trái bước bước 2 chuyển đi nghiêm, quay mặt sang phải (trái) 45° chào.\n2. Đi nghiêm chào chuyển thành đi đều thôi chào ("Đi đều - BƯỚC" rơi vào chân trái): Cử động 1 bước bước 1 (đi nghiêm) quay mặt về trước; Cử động 2 bước bước 2 chuyển đi đều, đánh mặt xuống 15°.',
        diemToiDa: 4,
      },
    ],
  },
];

/** Danh sách phẳng toàn bộ mục chấm của 10 đề để nạp vào bảng DONGTAC (40 mục = 10 đề x 4 ý). */
export const MUC_DE_THI_PHANG: MucDeThi[] = DE_THI_MAU.flatMap((de) =>
  de.muc.map((m, idx) => ({
    maDT: m.maDT,
    maDe: de.maDe,
    tenDe: de.tenDe,
    phan: m.phan,
    cauHoi: m.phan === "Câu 1" ? de.cau1 : de.cau2,
    tenDT: m.tenDT,
    khauLenh: m.khauLenh,
    yeuCauKyThuat: m.yeuCauKyThuat,
    diemToiDa: m.diemToiDa,
    thuTu: idx + 1,
  })),
);

export const MAU_LOI_LY_THUYET: Array<[string, string]> = [
  ["Thiếu ý chính", "Trình bày thiếu ý hoặc chưa đủ nội dung điều lệnh"],
  ["Nhầm thuật ngữ/số liệu", "Nhầm trích dẫn điều khoản, số liệu hoặc đối tượng"],
  ["Diễn đạt chưa rõ", "Trả lời lúng túng, chưa mạch lạc"],
];

export const MAU_LOI_THUC_HANH: Array<[string, string]> = [
  ["Sai tư thế", "Tư thế không đúng yêu cầu kỹ thuật"],
  ["Sai nhịp, khẩu lệnh", "Thực hiện không đúng nhịp hoặc hô sai khẩu lệnh"],
  ["Thiếu dứt khoát", "Động tác chậm, thiếu dứt khoát, chưa đều"],
  ["Sai hướng, cự ly", "Sai góc quay, độ dài bước hoặc vị trí đặt tay"],
];
