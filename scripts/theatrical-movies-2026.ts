import { addDays, vietnamToday } from "@/lib/movie/status";
import { datesBetween, SHOWTIME_DAYS_AHEAD } from "@/lib/showtime/time";
import { AgeRating } from "@/models/age-rating";
import { Auditorium } from "@/models/auditorium";
import { Format } from "@/models/format";
import { Genre } from "@/models/genre";
import { Movie } from "@/models/movie";
import { User } from "@/models/user";
import { createShowtimesBulk } from "@/services/showtime.service";

// Vietnam-wide opening dates, excluding previews. The source beside each entry is the local exhibitor.
const films = [
  // https://www.galaxycine.vn/dat-ve/project-hail-mary/
  {
    room: 1, time: "10:00",
    title: "Thoát Khỏi Tận Thế", originalTitle: "Project Hail Mary", releaseDate: "2026-03-20", durationMin: 157,
    director: "Phil Lord, Christopher Miller", cast: "Ryan Gosling, Sandra Hüller, Milana Vayntrub",
    genres: ["Khoa học viễn tưởng", "Phiêu lưu"], rating: "T13",
    synopsis: "Tỉnh dậy trên một con tàu xa Trái Đất, thầy giáo Ryland Grace phải tìm ra thứ đang làm Mặt Trời lụi dần. Một cuộc gặp giữa các vì sao thay đổi cách anh giải bài toán ấy.",
    poster: "3/3b/Project_Hail_Mary_poster.jpg", videoId: "P0XN3-n-2Lo",
  },
  // https://www.galaxycine.vn/phim/hoppers/
  {
    room: 2, time: "10:00",
    title: "Cú Nhảy Kỳ Diệu", originalTitle: "Hoppers", releaseDate: "2026-03-13", durationMin: 105,
    director: "Daniel Chong", cast: "Piper Curda, Bobby Moynihan, Jon Hamm", genres: ["Hoạt hình", "Phiêu lưu", "Hài"], rating: "P",
    synopsis: "Mabel chuyển ý thức vào một chú hải ly robot để trò chuyện với động vật. Cô sớm nhận ra cư dân quanh ao có những kế hoạch riêng cho nơi chúng sống.",
    poster: "6/6c/Hoppers_film_poster.jpg", videoId: "Zq02dypd0i8",
  },
  // https://www.galaxycine.vn/phim/toy-story-5/
  {
    room: 3, time: "10:00",
    title: "Câu Chuyện Đồ Chơi 5", originalTitle: "Toy Story 5", releaseDate: "2026-06-19", durationMin: 102,
    director: "Andrew Stanton, Kenna Harris (đồng đạo diễn)", cast: "Tom Hanks, Tim Allen, Joan Cusack", genres: ["Hoạt hình", "Hài", "Phiêu lưu"], rating: "P",
    synopsis: "Một món đồ công nghệ thu hút sự chú ý của Bonnie. Jessie, Woody và Buzz phải tìm lại chỗ đứng của đồ chơi trong những giờ chơi của cô bé.",
    poster: "0/08/Toy_Story_5_poster.jpg", videoId: "c51ND9Hdbw0",
  },
  // https://www.galaxycine.vn/phim/the-super-mario-galaxy-movie/
  {
    room: 1, time: "18:30",
    title: "Phim Super Mario Thiên Hà", originalTitle: "The Super Mario Galaxy Movie", releaseDate: "2026-04-03", durationMin: 99,
    director: "Aaron Horvath, Michael Jelenic", cast: "Chris Pratt, Anya Taylor-Joy, Jack Black", genres: ["Hoạt hình", "Phiêu lưu"], rating: "P",
    synopsis: "Mario và Luigi bước ra ngoài Vương quốc Nấm trong một chuyến phiêu lưu giữa các thiên hà. Bowser Jr. cũng lên đường với kế hoạch của riêng mình.",
    poster: "b/bf/The_Super_Mario_Galaxy_Movie_poster.jpeg", videoId: "En5QZmL5R1s",
  },
  // https://www.galaxycine.vn/dat-ve/michael/
  {
    room: 2, time: "18:30",
    title: "Michael", originalTitle: "Michael", releaseDate: "2026-04-22", durationMin: 127,
    director: "Antoine Fuqua", cast: "Jaafar Jackson, Laura Harrier, Miles Teller", genres: ["Tâm lý"], rating: "K",
    synopsis: "Từ những ngày hát cùng các anh trong nhóm Jackson 5, Michael Jackson dần định hình giọng hát, vũ đạo và con đường riêng trên sân khấu.",
    poster: "3/37/Michael_%282026_film_poster%29.png", videoId: "mbtgEE6rkxw",
  },
  // https://www.galaxycine.vn/dat-ve/the-devil-wears-prada-2/
  {
    room: 3, time: "18:30",
    title: "Yêu Nữ Thích Hàng Hiệu 2", originalTitle: "The Devil Wears Prada 2", releaseDate: "2026-05-08", durationMin: 119,
    director: "David Frankel", cast: "Meryl Streep, Anne Hathaway, Emily Blunt, Stanley Tucci", genres: ["Tâm lý", "Hài"], rating: "T13",
    synopsis: "Andy trở lại thế giới của tạp chí Runway. Hai mươi năm sau lần đầu làm việc cùng Miranda Priestly, cô gặp lại những đồng nghiệp cũ trong một ngành thời trang đã đổi khác.",
    poster: "9/97/The_Devil_Wears_Prada_2_%28film_poster%29.png", videoId: "e9HXmMnUEdE",
  },
  // https://www.galaxycine.vn/dat-ve/transformers-one/
  {
    room: 1, time: "21:30",
    title: "Transformers Một", originalTitle: "Transformers One", releaseDate: "2024-09-27", durationMin: 104,
    director: "Josh Cooley", cast: "Chris Hemsworth, Brian Tyree Henry, Scarlett Johansson, Keegan-Michael Key",
    genres: ["Hoạt hình", "Hành động", "Phiêu lưu"], rating: "T13",
    synopsis: "Trên hành tinh Cybertron, hai người bạn Orion Pax và D-16 phát hiện một bí mật về quê hương mình. Lựa chọn của mỗi người dẫn họ đến hai cái tên đối địch: Optimus Prime và Megatron.",
    poster: "a/a4/Transformers_One_Official_Poster.jpg", videoId: "5a09yJU-mCI",
  },
  // https://www.galaxycine.vn/dat-ve/dune-3/
  {
    room: 2, time: "14:00",
    title: "Dune: Hành Tinh Cát – Phần Ba", originalTitle: "Dune: Part Three", releaseDate: "2026-12-18", durationMin: 150,
    director: "Denis Villeneuve", cast: "Timothée Chalamet, Zendaya, Rebecca Ferguson, Robert Pattinson",
    genres: ["Khoa học viễn tưởng", "Hành động"], rating: "T16",
    synopsis: "Sau khi giành được ngai vàng, Paul Atreides phải đối diện với cái giá của quyền lực và những hệ quả mà cuộc chiến từ Arrakis mang đến cho cả đế chế.",
    poster: "7/7b/Dune_Part_Three_poster.jpg", videoId: "CrDDatdCtUk",
  },
  // https://www.bhdstar.vn/phim/avengers-doomsday-avengers-ngay-tan-the
  // https://www.venuscinema.vn/phim/avengers-ngay-tan-the
  {
    room: 1, time: "14:00",
    title: "Avengers: Ngày Tận Thế", originalTitle: "Avengers: Doomsday", releaseDate: "2026-12-18", durationMin: 165,
    director: "Anthony Russo, Joe Russo", cast: "Robert Downey Jr., Chris Hemsworth, Pedro Pascal",
    genres: ["Hành động", "Khoa học viễn tưởng", "Phiêu lưu"], rating: "T13",
    synopsis: "Các Avengers gặp Fantastic Four khi hiểm họa từ Victor von Doom đe dọa nhiều thế giới. Những người hùng phải tìm cách phối hợp trước một kẻ thù chung.",
    poster: "e/ee/Avengers_Doomsday_poster.jpg", videoId: "irVNGjRFZGk",
  },
  // https://www.vietphucinema.com/phim/jumanji-the-gioi-dao-chieu.htm
  {
    room: 3, time: "14:00",
    title: "Jumanji: Thế Giới Đảo Chiều", originalTitle: "Jumanji: Open World", releaseDate: "2026-12-25", durationMin: 126,
    director: "Jake Kasdan", cast: "Dwayne Johnson, Kevin Hart, Jack Black, Karen Gillan",
    genres: ["Phiêu lưu", "Hài"], rating: "P",
    synopsis: "Trò chơi Jumanji thoát khỏi chiếc máy và mang cả khu rừng đến thế giới thật. Nhóm bạn phải đối phó với luật chơi ngay trên sân nhà.",
    poster: "1/1d/Jumanji_Open_World_poster.jpg", videoId: "lfj8XztkIXA",
  },
];

export async function seedTheatricalMovies() {
  const [admin, format, genres, ratings, rooms] = await Promise.all([
    User.findOne({ role: "admin", status: "active" }).orFail(),
    Format.findOne({ name: "2D" }).orFail(), Genre.find().lean(), AgeRating.find().lean(),
    Auditorium.find({ name: /\(mẫu\)$/, currentLayoutId: { $exists: true } }).sort({ _id: 1 }).limit(3),
  ]);
  if (rooms.length < 3) throw new Error("Cần ba phòng mẫu từ seed:catalog.");
  const today = vietnamToday();
  const dates = datesBetween(addDays(today, -1), addDays(today, SHOWTIME_DAYS_AHEAD));
  // Example repertory screenings in demo rooms. Official release dates above stay fixed.
  for (const film of films) {
    const { genres: names, rating, poster, videoId, room, time, ...metadata } = film;
    const movie = await Movie.findOneAndUpdate({ originalTitle: film.originalTitle, releaseDate: film.releaseDate }, {
      $set: { trailer: { provider: "youtube", videoId } },
      $setOnInsert: {
        ...metadata, genreIds: genres.filter(g => names.includes(g.name)).map(g => g._id),
        ageRatingId: ratings.find(r => r.code === rating)?._id, formatIds: [format._id], language: "Tiếng Anh",
        posterUrl: "https://upload.wikimedia.org/wikipedia/en/" + poster,
      },
    }, { upsert: true, returnDocument: "after", runValidators: true });
    const days = dates.filter(date => date >= film.releaseDate);
    if (days.length === 0) continue;
    const result = await createShowtimesBulk({
      movieId: movie.id, formatId: format.id, auditoriumIds: [rooms[room - 1].id], dates: days,
      times: [time],
    }, admin.id);
    if (!result.ok) throw new Error(`${film.title}: ${result.error}`);
    console.log(`${film.title}: thêm ${result.data.created} suất mẫu.`);
  }
  return Movie.findOne({ originalTitle: films[0].originalTitle, releaseDate: films[0].releaseDate }).orFail();
}
