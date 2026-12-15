/**
 * Pengaturan analisis tetap. Dengan kedalaman tetap, satu thread, dan hash dikosongkan per posisi,
 * hasilnya selalu sama di perangkat mana pun, sehingga siapa saja bisa menghitung ulang dan memeriksanya.
 * Mengubah nilai ini membuat analisis lama tidak sebanding; samakan juga dengan save_game_analysis di database.
 */
export const ANALYSIS_ENGINE = "stockfish-19-lite";
export const ANALYSIS_DEPTH = 14;
/** Lebih pendek dari ini, angka akurasi tidak bermakna. */
export const MIN_PLIES = 4;
