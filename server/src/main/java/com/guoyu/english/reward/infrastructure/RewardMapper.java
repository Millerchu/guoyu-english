package com.guoyu.english.reward.infrastructure;

import java.time.LocalDate;
import java.util.List;

import org.apache.ibatis.annotations.Insert;
import org.apache.ibatis.annotations.Mapper;
import org.apache.ibatis.annotations.Param;
import org.apache.ibatis.annotations.Select;

import com.guoyu.english.reward.api.StreakBadge;

@Mapper
public interface RewardMapper {

    @Insert("""
            INSERT INTO streak_badge_award (child_id, milestone, awarded_day)
            SELECT child_id, milestone, awarded_day FROM reward_streak_eligible_badge
            WHERE child_id = #{childId}
            ON CONFLICT (child_id, milestone) DO NOTHING
            """)
    void grantEligibleBadges(@Param("childId") long childId);

    @Select("SELECT timezone_id FROM child_profile WHERE id = #{childId}")
    String findTimezoneId(@Param("childId") long childId);

    @Select("""
            SELECT consecutive_days, latest_completed_day
            FROM reward_streak_progress(#{childId}, #{asOfLearningDay})
            """)
    StreakProgressRow findStreakProgress(@Param("childId") long childId,
                                       @Param("asOfLearningDay") LocalDate asOfLearningDay);

    @Select("""
            SELECT milestone, awarded_day FROM streak_badge_award
            WHERE child_id = #{childId} AND awarded_day <= #{asOfLearningDay}
            ORDER BY milestone
            """)
    List<StreakBadge> listAwards(@Param("childId") long childId, @Param("asOfLearningDay") LocalDate asOfLearningDay);

    @Select("SELECT COALESCE(SUM(delta), 0) FROM star_ledger WHERE child_id = #{childId}")
    long sumConfirmedStars(@Param("childId") long childId);
}
