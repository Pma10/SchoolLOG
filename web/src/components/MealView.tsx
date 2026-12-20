import { Link } from "react-router-dom";
import { MEAL_NAMES, type Dish, type Meal } from "../types";

export function Dishes({ dishes, hide }: { dishes: Dish[]; hide: boolean }) {
  const shown = hide ? dishes.filter((d) => !d.conflict) : dishes;
  const hidden = dishes.length - shown.length;
  return (
    <div>
      {shown.map((d, i) => (
        <div key={i} className={"dish" + (d.conflict ? " conflict" : "")}>
          <span className="dish-name">{d.name}</span>
          {d.conflict && <span className="badge warn">⚠ 알레르기</span>}
        </div>
      ))}
      {hidden > 0 && (
        <p className="dish-note">
          알레르기 메뉴 {hidden}개를 숨겼어요 · <Link to="/settings">설정</Link>
        </p>
      )}
    </div>
  );
}

function MealMeta({ meal }: { meal: Meal }) {
  if (!meal.nutrients && !meal.origin) return null;
  return (
    <details>
      <summary className="label">영양·원산지</summary>
      {meal.nutrients && <p className="dish-note" style={{ whiteSpace: "pre-line" }}>{meal.nutrients}</p>}
      {meal.origin && <p className="dish-note" style={{ whiteSpace: "pre-line" }}>{meal.origin}</p>}
    </details>
  );
}

/** 하루치 급식. 중식은 바로, 조식·석식은 접어서 보여준다. */
export default function MealView({ meals, hide }: { meals: Meal[]; hide: boolean }) {
  if (!meals.length) return <p className="empty">급식 정보가 없어요</p>;
  const sorted = [...meals].sort((a, b) => (a.mealType === 2 ? -1 : b.mealType === 2 ? 1 : a.mealType - b.mealType));
  return (
    <div>
      {sorted.map((m) =>
        m.mealType === 2 ? (
          <div key={m.mealType}>
            <Dishes dishes={m.dishes} hide={hide} />
            {m.kcal && <p className="dish-note">{m.kcal}</p>}
            <MealMeta meal={m} />
          </div>
        ) : (
          <details key={m.mealType}>
            <summary className="label">{MEAL_NAMES[m.mealType]}</summary>
            <Dishes dishes={m.dishes} hide={hide} />
            <MealMeta meal={m} />
          </details>
        ),
      )}
    </div>
  );
}
