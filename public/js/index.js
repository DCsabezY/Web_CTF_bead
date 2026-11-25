// Főoldal: üdvözlés a regisztrált csapatnak és élő statisztika az API-ból.

const csapat = localStorage.getItem("csapatnev");

$(function () {
  // Ha már van csapat, a regisztráció helyett üdvözöljük.
  if (csapat) {
    $("#udvozles").text("Üdv újra, " + csapat + "! Folytasd a feladatokkal.").removeClass("d-none");
    $("#regisztracio-gomb").hide();
  }

  // A statisztikát az eredménytábla végpontjából számoljuk.
  // Ha a szerver nem érhető el, a "–" jelek maradnak.
  $.getJSON(API_BASE + "/api/scoreboard").done(function (adat) {
    $("#stat-csapatok").text(adat.teams.length);
    $("#stat-feladatok").text(adat.total);

    // A lista már rendezett, így az első pontot szerzett csapat vezet.
    const vezeto = adat.teams.find((t) => t.points > 0);
    $("#stat-vezeto").text(vezeto ? vezeto.name : "még senki");
  });
});
