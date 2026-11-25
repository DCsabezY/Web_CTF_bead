// Eredménytábla: a sorok lekérése az API-ból és a táblázat feltöltése jQuery-vel.

// A saját csapat neve (ha van), hogy a sorát kiemelhessük.
const sajatCsapat = localStorage.getItem("csapatnev");

// Az első három helyezett érmet kap a sorszám helyett.
const ERMEK = ["🥇", "🥈", "🥉"];

// Egy táblázatsor (<tr>) létrehozása egy csapat adataiból.
function sorKeszit(csapat, osszesFeladat) {
  const $sor = $("<tr>");
  if (csapat.name === sajatCsapat) {
    $sor.addClass("sajat-csapat");
  }

  // Érmet csak pontot szerzett csapat kap.
  const helyezes = csapat.points > 0 && csapat.rank <= 3 ? ERMEK[csapat.rank - 1] : csapat.rank + ".";

  // Csapatszín: kis színes kör a név előtt; a színt a .css() állítja be.
  const $szin = $("<span>").addClass("csapatszin-pont").css("background-color", csapat.color);

  const utolso = csapat.lastSolve ? new Date(csapat.lastSolve).toLocaleString("hu-HU") : "–";

  $sor.append(
    $("<td>").addClass("helyezes").text(helyezes),
    $("<td>").append($szin, $("<span>").text(csapat.name)),
    $("<td>").addClass("pont text-end").text(csapat.points),
    $("<td>").addClass("text-center").text(csapat.solvedCount + " / " + osszesFeladat),
    $("<td>").text(utolso)
  );
  return $sor;
}

// Az eredménytábla lekérése és a tbody újratöltése.
function eredmenytablaBetoltese() {
  $.getJSON(API_BASE + "/api/scoreboard")
    .done(function (adat) {
      const $tbody = $("#eredmenytabla tbody");
      $tbody.empty(); // a régi sorok törlése

      if (adat.teams.length === 0) {
        $tbody.append(
          $("<tr>").append(
            $("<td>").attr("colspan", 5).addClass("text-center text-secondary").text("Még nincs regisztrált csapat.")
          )
        );
      }

      for (const csapat of adat.teams) {
        $tbody.append(sorKeszit(csapat, adat.total));
      }

      $("#frissitve").text(new Date().toLocaleTimeString("hu-HU"));
      $("#betoltes-hiba").addClass("d-none");
    })
    .fail(function () {
      $("#betoltes-hiba").text("Az eredménytábla nem tölthető be: a szerver nem érhető el.").removeClass("d-none");
    });
}

$(function () {
  eredmenytablaBetoltese();
  // Automatikus frissítés 30 másodpercenként (30 000 ms)
  setInterval(eredmenytablaBetoltese, 30000);
});
