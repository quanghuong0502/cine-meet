// npm run seed:full — catalog and showtimes first, then one linked demo dataset.
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/db";
import { APPOINTMENT_STATUSES } from "@/lib/appointment/state";
import { vietnamToday } from "@/lib/movie/status";
import { Appointment } from "@/models/appointment";
import { Auditorium } from "@/models/auditorium";
import { AuditoriumLayout } from "@/models/auditorium-layout";
import { AuditoriumReview } from "@/models/auditorium-review";
import { Branch } from "@/models/branch";
import { Expense } from "@/models/expense";
import { FnbItem } from "@/models/fnb-item";
import { FriendGroup } from "@/models/friend-group";
import { Friendship } from "@/models/friendship";
import { ManualViewing } from "@/models/manual-viewing";
import { Movie } from "@/models/movie";
import { MovieRating } from "@/models/movie-rating";
import { Notification } from "@/models/notification";
import { NotificationDelivery } from "@/models/notification-delivery";
import { RoomReport } from "@/models/room-report";
import { ScheduledNotification } from "@/models/scheduled-notification";
import { SeatClaim } from "@/models/seat-claim";
import { SeatMark } from "@/models/seat-mark";
import { SeatRating } from "@/models/seat-rating";
import { Showtime } from "@/models/showtime";
import { User } from "@/models/user";
import { pairKey } from "@/services/friend.service";

async function seedFull() {
  if (existsSync(".env.local")) process.loadEnvFile(".env.local");
  if (process.env.NODE_ENV === "production" && process.env.SEED_ALLOW_PRODUCTION !== "1") {
    throw new Error("Đặt SEED_ALLOW_PRODUCTION=1 để nạp dữ liệu mẫu ở production.");
  }
  await connectToDatabase();
  // Only MongoDB is populated by this command. The individual catalog/movie seeds can also upload artwork.
  const env = { ...process.env, CLOUDINARY_API_KEY: "", CLOUDINARY_API_SECRET: "" };
  function run(script: string, ...args: string[]) {
    execFileSync(process.execPath, ["--import", "tsx", script, ...args], { env, stdio: "inherit" });
  }
  if (!(await User.exists({ role: "admin", status: "active" }))) run("scripts/seed.ts");
  run("scripts/seed-catalog.ts");
  run("scripts/seed-movies.ts", "--sample-rooms");

  const movie = await Movie.findOne({ title: "Hành Trình Cuối Cùng (mẫu)" }).orFail();
  const rooms = await Auditorium.find({ name: /\(mẫu\)$/ }, "_id").lean();
  const filter = { movieId: movie._id, auditoriumId: { $in: rooms.map(room => room._id) } };
  const now = new Date();
  const past = await Showtime.findOne({ ...filter, endAt: { $lt: now } }).sort({ endAt: -1 }).orFail();
  const upcoming = await Showtime.find({ ...filter, auditoriumId: past.auditoriumId, startAt: { $gt: now } }).sort({ startAt: 1 }).limit(6);
  if (upcoming.length < 6) throw new Error("Cần ít nhất 6 suất chiếu mẫu sắp tới trong cùng phòng.");
  const room = await Auditorium.findById(past.auditoriumId).orFail();
  const branch = await Branch.findById(room.branchId).orFail();
  const food = await FnbItem.findOne({ brandId: branch.brandId, name: /\(mẫu\)$/ }).orFail();
  const password = randomBytes(15).toString("base64url");
  const passwordHash = await bcrypt.hash(password, 12);
  const models = [User, Friendship, FriendGroup, Appointment, SeatClaim, Expense, ManualViewing, SeatMark, SeatRating,
    MovieRating, AuditoriumReview, RoomReport, Notification, NotificationDelivery, ScheduledNotification];
  await Promise.all(models.map(model => model.init()));

  const created = await mongoose.connection.transaction(async session => {
    // This marker commits with the fixtures. A rerun preserves edits made while trying the app.
    const runs = mongoose.connection.collection<{ _id: string; createdAt: Date }>("seed_runs");
    const marker = await runs.updateOne({ _id: "full-demo-v1" }, { $setOnInsert: { createdAt: now } }, { upsert: true, session });
    if (!marker.upsertedCount) return false;
    const [an, binh, chi] = await User.create(["An", "Bình", "Chi"].map((name, i) => ({
      username: ["demo.an", "demo.binh", "demo.chi"][i], name: name + " (demo)", passwordHash,
      role: "user", status: "active", authProviders: ["credentials"], locale: "vi",
      monthlyBudget: { ticket: 300_000, fnb: 150_000 },
    })), { session, ordered: true });
    for (const [a, b] of [[an, binh], [an, chi], [binh, chi]]) {
      await new Friendship({ userA: a._id, userB: b._id, pairKey: pairKey(a.id, b.id), status: "accepted" }).save({ session });
    }
    await new FriendGroup({ ownerId: an._id, name: "Hội xem phim cuối tuần", memberIds: [binh._id, chi._id] }).save({ session });

    let next = 0;
    for (const status of APPOINTMENT_STATUSES) {
      const completed = status === "COMPLETED";
      const booked = completed || status === "CONFIRMED";
      const locked = booked || status === "PLANNING" || status === "PARTICIPANTS_LOCKED";
      const show = completed ? past : upcoming[next++];
      const option = { _id: new mongoose.Types.ObjectId(), startAt: show.startAt, showtimeId: show._id, proposedBy: an._id,
        votes: locked ? [{ userId: binh._id, vote: "yes" }] : [] };
      const appt = new Appointment({
        creatorId: an._id, movieId: movie._id, status, timeOptions: [option],
        participants: [{ userId: binh._id, status: locked ? "accepted" : "invited" }],
        ...(locked && { chosenOptionId: option._id, lockedStartAt: show.startAt, showtimeFromPoll: true }),
        ...((booked || status === "PLANNING") && { showtimeId: show._id }),
        ...(status === "CANCELLED" && { cancelReason: "Cả nhóm đổi lịch." }),
      });
      if (booked) {
        const layout = await AuditoriumLayout.findById(show.layoutId).session(session).orFail();
        const taken = await SeatClaim.distinct("seatCode", { showtimeId: show._id }).session(session);
        const seats = layout.seats.filter(s => s.span === 1 && !s.flags.includes("broken") && !taken.includes(s.code));
        if (seats.length < 2) throw new Error("Không đủ hai ghế trống trong suất mẫu.");
        appt.confirmedAt = completed ? new Date(show.startAt.getTime() - 3_600_000) : now;
        const attendees = [an, binh];
        for (const [i, user] of attendees.entries()) {
          const seatCode = seats[i].code;
          appt.seats.push({ userId: user._id, seatCode });
          appt.estimate.push({ userId: user._id, ticket: 80_000, fnb: food.price, other: 0 });
          await new SeatClaim({ appointmentId: appt._id, showtimeId: show._id, seatCode }).save({ session });
          if (completed) {
            for (const [category, amount] of [["ticket", 80_000], ["fnb", food.price]] as const) {
              await new Expense({ appointmentId: appt._id, userId: user._id, category, amount, date: show.endAt }).save({ session });
            }
          }
        }
        appt.fnb.push({ kind: "item", refId: food._id, name: food.name, unitPrice: food.price, quantity: attendees.length });
        if (completed) {
          appt.completedAt = show.endAt;
          appt.actualCost = { ticket: 160_000, fnb: 2 * food.price, other: 0, total: 160_000 + 2 * food.price };
          const location = { userId: an._id, auditoriumId: room._id, layoutId: layout._id, seatCode: seats[0].code };
          await new SeatRating({ ...location, appointmentId: appt._id, rating: 5 }).save({ session });
          await new SeatMark({ ...location, kind: "favorite", note: "Nhìn màn hình rõ." }).save({ session });
        } else {
          await new ScheduledNotification({ appointmentId: appt._id, type: "reminder", minutesBefore: 30,
            sendAt: new Date(show.startAt.getTime() - 30 * 60_000) }).save({ session });
        }
      }
      await appt.save({ session });
      if (status === "INVITING") {
        const note = await new Notification({ recipientId: binh._id, type: "appointment_invited",
          payload: { appointmentId: appt.id, actorName: an.name, movieTitle: movie.title } }).save({ session });
        await new NotificationDelivery({ notificationId: note._id, channel: "inapp", status: "sent" }).save({ session });
      }
    }
    const manual = await new ManualViewing({ userId: an._id, movieId: movie._id, date: vietnamToday(past.startAt),
      note: "Buổi xem riêng của An." }).save({ session });
    await new Expense({ userId: an._id, manualViewingId: manual._id, category: "ticket", amount: 100_000, date: past.startAt }).save({ session });
    await new MovieRating({ userId: an._id, movieId: movie._id, rating: 5, comment: "Cảnh quay đẹp." }).save({ session });
    await new AuditoriumReview({ userId: an._id, auditoriumId: room._id, sound: 5, ac: 4, cleanliness: 5 }).save({ session });
    await new RoomReport({ userId: chi._id, auditoriumId: room._id, note: "Vui lòng kiểm tra đèn chỉ dẫn lối đi." }).save({ session });
    return true;
  });
  console.log(created ? `Đã tạo bộ demo. Tài khoản: demo.an, demo.binh, demo.chi. Mật khẩu ban đầu: ${password}` : "Bộ demo đã tồn tại.");
}
seedFull().catch((error: Error) => {
  console.error("Seed thất bại:", error.message);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
