// Feladatok oldal: a feladatkártyák betöltése az API-ból és a flagek beküldése.

// A csapat neve, amelyet a regisztráció a localStorage-ba mentett. Ha nincs, null.
// (let, mert ha a szerveren már nem létezik a csapat, null-ra állítjuk.)
let csapat = localStorage.getItem("csapatnev");

// Kategóriánként más színű Bootstrap-címke
const KATEGORIA_SZINEK = {
  "Kódolás": "text-bg-info",
  "Kriptográfia": "text-bg-warning",
  "Web": "text-bg-primary",
  "Felderítés": "text-bg-danger",
};

// A csapat eddigi pontszáma (a megoldott feladatok pontjainak összege)
let pontszam = 0;

// ---------- Kártyák létrehozása ----------

// Egy feladatkártya felépítése jQuery-vel, új HTML elemekből.
// A szövegeket .text()-tel tesszük be, így az esetleges HTML-kód nem fut le (XSS ellen).
function kartyaKeszit(feladat) {
  const $fejlec = $("<div>").addClass("d-flex justify-content-between align-items-center mb-2").append(
    $("<span>").addClass("badge " + (KATEGORIA_SZINEK[feladat.category] || "text-bg-secondary")).text(feladat.category),
    $("<span>").addClass("pont").text(feladat.points + " pont")
  );

  // A "Megoldva" jelzés alapból rejtett, megoldáskor jelenik meg.
  const $cim = $("<h2>").addClass("h5 card-title").text(feladat.title + " ").append(
    $("<span>").addClass("badge text-bg-success megoldva-jel").text("✓ Megoldva").hide()
  );

  const $leiras = $("<p>").addClass("card-text").text(feladat.description);

  // Flagbeküldő űrlap: beviteli mező és gomb egy Bootstrap input-groupban
  const $urlap = $("<form>").addClass("flag-urlap mt-auto").append(
    $("<div>").addClass("input-group").append(
      $("<input>").attr({ type: "text", placeholder: "CTF{...}", "aria-label": "Flag" }).addClass("form-control flag-input"),
      $("<button>").attr("type", "submit").addClass("btn btn-ctf").text("Beküldés")
    )
  );

  // Ide kerül a "Helyes!" / "Hibás flag" visszajelzés
  const $visszajelzes = $("<div>").addClass("visszajelzes mt-2");

  // A kártya a feladat azonosítóját data-id attribútumban tárolja (beküldéskor kell).
  const $kartya = $("<div>")
    .addClass("card ctf-kartya feladat-kartya h-100")
    .attr("data-id", feladat.id)
    .append(
      $("<div>").addClass("card-body d-flex flex-column").append($fejlec, $cim, $leiras, $urlap, $visszajelzes)
    );

  // A Bootstrap rácsban minden kártya egy oszlopba (col) kerül.
  return $("<div>").addClass("col").append($kartya);
}

// A kártya megoldott állapotba állítása. Animáció csak friss megoldásnál kell,
// oldalbetöltéskor (korábban megoldott feladat) nem.
function megoldottraAllit($kartya, animalva) {
  $kartya.addClass("megoldott");

  if (animalva) {
    $kartya.find(".flag-urlap").slideUp(400);
    $kartya.find(".megoldva-jel").fadeIn(600);
    // CSS-animáció (villanás); a végén levesszük az osztályt, hogy újra indítható legyen.
    $kartya.addClass("villan").one("animationend", function () {
      $kartya.removeClass("villan");
    });
  } else {
    $kartya.find(".flag-urlap").hide();
    $kartya.find(".megoldva-jel").show();
  }
}

// Visszajelzés kiírása a kártya aljára: zöld, ha helyes, piros, ha hibás.
function visszajelzesKiir($kartya, uzenet, helyes) {
  $kartya
    .find(".visszajelzes")
    .text(uzenet)
    .toggleClass("helyes", helyes)
    .toggleClass("hibauzenet", !helyes);
}

// Hibás beküldésnél a kártya megrázkódik (CSS-animáció).
function rezget($kartya) {
  $kartya.addClass("rezeg").one("animationend", function () {
    $kartya.removeClass("rezeg");
  });
}

// ---------- Betöltés ----------

function feladatokBetoltese() {
  // Ha van csapat, a nevét is elküldjük, hogy a szerver jelezze a megoldott feladatokat.
  // Az encodeURIComponent az ékezeteket és a szóközt is URL-be illő formára alakítja.
  let url = API_BASE + "/api/challenges";
  if (csapat) {
    url += "?team=" + encodeURIComponent(csapat);
  }

  $.getJSON(url)
    .done(function (feladatok) {
      $("#betoltes").remove();

      for (const feladat of feladatok) {
        const $oszlop = kartyaKeszit(feladat);
        $("#feladatok").append($oszlop);

        if (feladat.solved) {
          megoldottraAllit($oszlop.find(".feladat-kartya"), false);
          pontszam += feladat.points;
        }
      }
      $("#pontszam").text(pontszam);

      // Csapat nélkül a beküldés le van tiltva.
      if (!csapat) {
        $(".flag-urlap input, .flag-urlap button").prop("disabled", true);
      }
    })
    .fail(function () {
      $("#betoltes").remove();
      $("#betoltes-hiba").text("A feladatok nem tölthetők be: a szerver nem érhető el.").removeClass("d-none");
    });
}

// ---------- Eseménykezelők ----------

// A csapat adatainak megjelenítése, vagy a regisztrációs/belépési sáv, ha nincs csapat
function fejlecMegjelenitese() {
  if (csapat) {
    $("#csapat-nev").text(csapat);
    $("#csapat-info").removeClass("d-none");
  } else {
    $("#nincs-csapat").removeClass("d-none");
  }
}

$(function () {
  if (csapat) {
    // Létezik még a tárolt csapat a szerveren? (Pl. a teams.json törlése vagy
    // az npm run demo után már nem.) Ha nem, a nevet elfelejtjük.
    $.getJSON(API_BASE + "/api/teams/" + encodeURIComponent(csapat))
      .fail(function (xhr) {
        // Csak a 404 jelenti, hogy nincs ilyen csapat; ha a szerver nem érhető el,
        // a nevet megtartjuk.
        if (xhr.status === 404) {
          localStorage.removeItem("csapatnev");
          csapat = null;
          $("#belepes-hiba").text("A korábban használt csapat már nem létezik. Regisztrálj újra!");
        }
      })
      .always(function () {
        fejlecMegjelenitese();
        feladatokBetoltese();
      });
  } else {
    fejlecMegjelenitese();
    feladatokBetoltese();
  }

  // Kilépés: a csapatnév törlése a böngészőből, majd az oldal újratöltése.
  // A csapat a lenti belépéssel bármikor visszaléphet.
  $("#kilepes").on("click", function () {
    localStorage.removeItem("csapatnev");
    location.reload();
  });

  // Belépés meglévő csapattal (pl. kilépés után vagy másik böngészőből).
  // Jelszó nincs: a szerver csak megmondja, létezik-e ilyen nevű csapat.
  $("#belepes-urlap").on("submit", function (esemeny) {
    esemeny.preventDefault();

    const nev = $("#belepes-nev").val().trim();
    if (nev === "") {
      $("#belepes-hiba").text("Írd be a csapat nevét.");
      return;
    }

    $.getJSON(API_BASE + "/api/teams/" + encodeURIComponent(nev))
      .done(function (adat) {
        // A szerver a pontos írásmódot adja vissza (pl. "bitbetyárok" → "Bitbetyárok").
        localStorage.setItem("csapatnev", adat.name);
        location.reload();
      })
      .fail(function (xhr) {
        $("#belepes-hiba").text(xhr.status === 404 ? "Nincs ilyen nevű csapat." : "A szerver nem érhető el.");
      });
  });

  // Flag beküldése. A kártyák később jönnek létre, mint ez a kód lefut, ezért az
  // eseményt a már létező szülőre (#feladatok) tesszük, és az a ".flag-urlap"
  // elemekről érkező submit eseményeket kezeli (eseménydelegálás).
  $("#feladatok").on("submit", ".flag-urlap", function (esemeny) {
    esemeny.preventDefault();

    const $urlap = $(this);
    const $kartya = $urlap.closest(".feladat-kartya");
    const $gomb = $urlap.find("button");
    const flag = $urlap.find("input").val().trim();

    if (flag === "") {
      visszajelzesKiir($kartya, "Írd be a flaget.", false);
      rezget($kartya);
      return;
    }

    $gomb.prop("disabled", true);

    $.ajax({
      url: API_BASE + "/api/submit",
      method: "POST",
      contentType: "application/json",
      data: JSON.stringify({ team: csapat, challengeId: $kartya.data("id"), flag: flag }),
    })
      .done(function (valasz) {
        if (valasz.correct) {
          visszajelzesKiir($kartya, valasz.message, true);
          if (!valasz.alreadySolved) {
            pontszam += valasz.points;
            $("#pontszam").text(pontszam);
          }
          megoldottraAllit($kartya, true);
        } else {
          visszajelzesKiir($kartya, valasz.message, false);
          rezget($kartya);
        }
      })
      .fail(function (xhr) {
        // Pl. 404, ha a böngészőben tárolt csapat már nem létezik a szerveren
        const uzenet = (xhr.responseJSON && xhr.responseJSON.error) || "A szerver nem érhető el.";
        visszajelzesKiir($kartya, uzenet, false);
      })
      .always(function () {
        $gomb.prop("disabled", false);
      });
  });
});
